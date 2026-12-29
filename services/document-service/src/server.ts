import express from "express";
import multer from "multer";
import { pool } from "./db.js";

const app = express();
const port = Number(process.env.PORT ?? 3003);

const requiredDocuments = new Map<string, string[]>([
  ["AUTO", ["constat", "photo_degats"]],
  ["HOME", ["photo_degats", "devis_reparation"]],
  ["HEALTH", ["facture_soins"]],
  ["TRAVEL", ["justificatif_voyage", "justificatif_incident"]],
]);

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/api/documents/requirements/:claimType", (req, res) => {
  const claimType = req.params.claimType.toUpperCase();
  const documents = requiredDocuments.get(claimType);

  if (!documents) {
    res.status(400).json({ error: "Type de sinistre inconnu" });
    return;
  }

  res.json({ claimType, requiredDocuments: documents });
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 1 },
});

app.post("/api/documents/preview", (req, res) => {
  upload.single("file")(req, res, (error) => {
    if (error) {
      const tooLarge = error instanceof multer.MulterError
        && error.code === "LIMIT_FILE_SIZE";

      res.status(tooLarge ? 413 : 400).json({
        error: tooLarge ? "Fichier limité à 5 Mio" : "Envoi multipart invalide",
      });
      return;
    }

    const documentType = req.body?.documentType;
    if (typeof documentType !== "string" || !documentType.trim() || !req.file) {
      res.status(400).json({ error: "Les champs documentType et file sont requis" });
      return;
    }

    res.json({
      documentType,
      fileName: req.file.originalname,
      sizeBytes: req.file.size,
    });
  });
});

app.post("/api/claims/:claimId/documents", (req, res) => {
  const { claimId } = req.params;
  if (!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(claimId)) {
    res.status(400).json({ error: "Identifiant de sinistre invalide" });
    return;
  }

  upload.single("file")(req, res, async (error) => {
    if (error) {
      const tooLarge = error instanceof multer.MulterError
        && error.code === "LIMIT_FILE_SIZE";
      res.status(tooLarge ? 413 : 400).json({
        error: tooLarge ? "Fichier limité à 5 Mio" : "Envoi multipart invalide",
      });
      return;
    }

    const file = req.file;
    const documentType = req.body?.documentType;
    if (!file || typeof documentType !== "string" || !documentType.trim()) {
      res.status(400).json({ error: "Les champs documentType et file sont requis" });
      return;
    }

    try {
      const claim = await pool.query(
        'SELECT "claimType" FROM claims WHERE id = $1',
        [claimId],
      );
      if (!claim.rows.length) {
        res.status(404).json({ error: "Sinistre introuvable" });
        return;
      }

      const expected = requiredDocuments.get(claim.rows[0].claimType);
      if (!expected?.includes(documentType)) {
        res.status(400).json({ error: "Pièce non prévue pour ce type de sinistre" });
        return;
      }

      const result = await pool.query(
        `INSERT INTO documents
           (id, "claimId", name, "fileName", "mimeType", size, content, "updatedAt")
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
         RETURNING id, "claimId", name, "fileName", size, status`,
        [claimId, documentType, file.originalname, file.mimetype, file.size, file.buffer],
      );

      res.status(201).json(result.rows[0]);
    } catch (error) {
      console.error("Erreur d’enregistrement du document", error);
      res.status(500).json({ error: "Échec de l’enregistrement" });
    }
  });
});

app.post("/api/claims/:claimId/documents/validate", async (req, res) => {
  const { claimId } = req.params;
  if (!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(claimId)) {
    res.status(400).json({ error: "Identifiant de sinistre invalide" });
    return;
  }

  try {
    const claim = await pool.query(
      'SELECT "claimType" FROM claims WHERE id = $1',
      [claimId],
    );
    if (!claim.rows.length) {
      res.status(404).json({ error: "Sinistre introuvable" });
      return;
    }

    const expected = requiredDocuments.get(claim.rows[0].claimType);
    if (!expected?.length) {
      res.status(500).json({ error: "Liste des pièces requises indisponible" });
      return;
    }

    const result = await pool.query<{ name: string; status: "VALID" | "INVALID" }>(
      `WITH latest AS (
         SELECT DISTINCT ON (name) id
         FROM documents
         WHERE "claimId" = $1 AND name = ANY($2::text[])
         ORDER BY name, "createdAt" DESC, id DESC
       )
       UPDATE documents AS d
       SET status = CASE
             WHEN d.size > 0 AND octet_length(d.content) = d.size
               THEN 'VALID'::"DocumentStatus"
             ELSE 'INVALID'::"DocumentStatus"
           END,
           "updatedAt" = CURRENT_TIMESTAMP
       FROM latest
       WHERE d.id = latest.id
       RETURNING d.name, d.status`,
      [claimId, expected],
    );

    const byName = new Map(result.rows.map(row => [row.name, row.status]));
    const documents = expected.map(name => ({
      name,
      status: byName.get(name) ?? "MISSING",
    }));

    let status = "VALID";
    if (documents.some(doc => doc.status === "INVALID")) {
      status = "INVALID";
    } else if (documents.some(doc => doc.status === "MISSING")) {
      status = "MISSING";
    }

    res.json({ claimId, status, documents });
  } catch (error) {
    console.error("Erreur de validation des documents", error);
    res.status(500).json({ error: "Échec de la validation" });
  }
});

app.listen(port, "0.0.0.0", () => {
  console.log(`document-service écoute sur le port ${port}`);
});