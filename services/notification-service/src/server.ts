import express from "express";
import { pool } from "./db.js";

const app = express();
const port = Number(process.env.PORT ?? 3006);
app.use(express.json());

const messages = new Map<string, string>([
  ["SUBMITTED", "Nous avons bien reçu votre déclaration de sinistre."],
  ["REJECTED_IDENTITY", "Nous avons refusé votre demande car votre identité n’a pas pu être vérifiée."],
  ["REJECTED_POLICY", "Nous avons refusé votre demande après vérification de votre contrat d’assurance."],
  ["REJECTED_FRAUD_RISK", "Votre demande a été refusée à l’issue du contrôle de risque."],
  ["AWAITING_DOCUMENTS", "Des pièces sont nécessaires pour examiner votre demande. Consultez la liste dans votre dossier."],
  ["SUSPENDED", "Le traitement de votre dossier est suspendu. Consultez votre dossier pour connaître les pièces à compléter."],
  ["REJECTED_DOCUMENTS", "Votre demande a été refusée après examen des pièces justificatives."],
  ["REJECTED_EXPERT", "Après examen de votre dossier, l’expert a refusé votre demande d’indemnisation."],
  ["REJECTED_PAYMENT", "Le paiement de votre indemnité a été refusé."],
  ["APPROVED", "L’expert a approuvé votre demande. Le montant de votre indemnité va être calculé."],
  ["PAID", "Le paiement de votre indemnité a été effectué."]
]);

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.param("claimId", (_req, res, next, claimId: string) => {
  if (!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(claimId)) {
    res.status(400).json({ error: "Identifiant de sinistre invalide" });
    return;
  }
  next();
});

app.post("/api/claims/:claimId/notifications", async (req, res) => {
  const { claimId } = req.params;
  const template = req.body?.template;
  const message = messages.get(template);

  if (!message) {
    res.status(400).json({ error: "Modèle de notification inconnu" });
    return;
  }

  try {
    const result = await pool.query(
      `INSERT INTO notifications (id, "claimId", template, message, "sentAt")
       SELECT gen_random_uuid(), id, $2, $3, CURRENT_TIMESTAMP
       FROM claims
       WHERE id = $1
       RETURNING id, "claimId", channel, template, message, "createdAt", "sentAt"`,
      [claimId, template, message],
    );

    if (!result.rows.length) {
      res.status(404).json({ error: "Sinistre introuvable" });
      return;
    }

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error("Erreur de création de la notification", error);
    res.status(500).json({ error: "Erreur interne" });
  }
});

app.get("/api/claims/:claimId/notifications", async (req, res) => {
  const { claimId } = req.params;

  try {
    const claim = await pool.query("SELECT id FROM claims WHERE id = $1", [claimId]);
    if (!claim.rows.length) {
      res.status(404).json({ error: "Sinistre introuvable" });
      return;
    }

    const result = await pool.query(
      `SELECT id, "claimId", channel, template, message, "createdAt", "sentAt"
       FROM notifications
       WHERE "claimId" = $1
       ORDER BY "createdAt", id`,
      [claimId],
    );

    res.json(result.rows);
  } catch (error) {
    console.error("Erreur de consultation des notifications", error);
    res.status(500).json({ error: "Erreur interne" });
  }
});

app.listen(port, "0.0.0.0", () => {
  console.log(`notification-service écoute sur le port ${port}`);
});