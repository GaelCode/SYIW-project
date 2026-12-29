import express from "express";
import { pool } from "./db.js";

const app = express();
const port = Number(process.env.PORT ?? 3005);
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.post("/api/payments/authorize", async (req, res) => {
  const { claimId, amount, iban } = req.body ?? {};

  if (typeof claimId !== "string" ||
      !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(claimId)) {
    res.status(400).json({ error: "Identifiant de sinistre invalide" });
    return;
  }

  if (typeof amount !== "string" ||
      !/^\d{1,10}(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
    res.status(400).json({ error: "Montant attendu en euros, par exemple \"3500.00\"" });
    return;
  }

  if (iban !== "DEMO-OK" && iban !== "DEMO-REFUS") {
    res.status(400).json({ error: "Compte de démonstration attendu : DEMO-OK ou DEMO-REFUS" });
    return;
  }

  const authorized = iban === "DEMO-OK";
  const status = authorized ? "AUTHORIZED" : "REJECTED";

  try {
    const inserted = await pool.query(
      `INSERT INTO payments
         (id, "claimId", amount, iban, authorized, status, "updatedAt")
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
       ON CONFLICT ("claimId") DO NOTHING
       RETURNING id, "claimId", amount, authorized, status`,
      [claimId, amount, iban, authorized, status],
    );

    if (inserted.rows.length) {
      res.status(201).json(inserted.rows[0]);
      return;
    }

    // Si le client répète la même demande, renvoyer le paiement existant.
    const existing = await pool.query(
      `SELECT id, "claimId", amount, authorized, status
       FROM payments
       WHERE "claimId" = $1 AND amount = $2 AND iban = $3`,
      [claimId, amount, iban],
    );

    if (existing.rows.length) {
      res.json(existing.rows[0]);
    } else {
      res.status(409).json({ error: "Un paiement différent existe déjà pour ce sinistre" });
    }
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "23503") {
      res.status(404).json({ error: "Sinistre introuvable" });
      return;
    }
    console.error("Erreur d’autorisation du paiement", error);
    res.status(500).json({ error: "Erreur interne" });
  }
});

app.post("/api/payments/:paymentId/execute", async (req, res) => {
  const { paymentId } = req.params;

  if (!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(paymentId)) {
    res.status(400).json({ error: "Identifiant de paiement invalide" });
    return;
  }

  try {
    const executed = await pool.query(
      `UPDATE payments
       SET status = 'PAID',
           "transactionId" = gen_random_uuid()::text,
           "updatedAt" = CURRENT_TIMESTAMP
       WHERE id = $1 AND status = 'AUTHORIZED' AND authorized = true
       RETURNING id, "claimId", amount, status, "transactionId"`,
      [paymentId],
    );

    if (executed.rows.length) {
      res.json(executed.rows[0]);
      return;
    }

    const existing = await pool.query(
      `SELECT id, "claimId", amount, status, "transactionId"
       FROM payments
       WHERE id = $1`,
      [paymentId],
    );

    const payment = existing.rows[0];
    if (!payment) {
      res.status(404).json({ error: "Paiement introuvable" });
      return;
    }

    if (payment.status === "PAID") {
      res.json(payment);
      return;
    }

    res.status(409).json({
      error: "Ce paiement ne peut pas être exécuté",
      status: payment.status,
    });
  } catch (error) {
    console.error("Erreur d’exécution du paiement", error);
    res.status(500).json({ error: "Erreur interne" });
  }
});

app.listen(port, "0.0.0.0", () => {
  console.log(`payment-service écoute sur le port ${port}`);
});