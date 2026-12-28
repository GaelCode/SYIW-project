import express, { type ErrorRequestHandler } from "express";
import { prisma } from "./db.js";
import { ClaimType } from "./generated/prisma/client.js";

const app = express();
const port = Number(process.env.PORT ?? 3001);
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

class InvalidClaim extends Error {}

function requiredText(body: Record<string, unknown>, key: string) {
  const value = body[key];
  if (typeof value !== "string" || !value.trim() || value.includes("\0")) {
    throw new InvalidClaim(`Champ invalide : ${key}`);
  }
  return value.trim();
}

function readClaim(body: Record<string, unknown>) {
  const email = requiredText(body, "email");
  const description = requiredText(body, "description");
  const claimType = requiredText(body, "claimType");
  const amount = body.claimedAmount;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InvalidClaim("Adresse email invalide");
  if ([...description].length > 500) throw new InvalidClaim("Description limitée à 500 caractères");
  if (!Object.hasOwn(ClaimType, claimType)) throw new InvalidClaim("Type de sinistre inconnu");
  if ((typeof amount !== "number" && typeof amount !== "string") ||
      !/^\d{1,10}(\.\d{1,2})?$/.test(String(amount)) || Number(amount) <= 0) {
    throw new InvalidClaim("Montant invalide (positif, deux décimales au maximum)");
  }

  return {
    customerId: requiredText(body, "customerId"),
    firstName: requiredText(body, "firstName"),
    lastName: requiredText(body, "lastName"),
    policyNumber: requiredText(body, "policyNumber"),
    email, description, claimType: claimType as ClaimType, claimedAmount: String(amount),
  };
}

app.post("/api/claims", async (req, res, next) => {
  try {
    const data = readClaim(req.body ?? {});
    const claim = await prisma.claim.create({
      data: { ...data, history: { create: { step: "SUBMISSION", status: "SUBMITTED" } } },
    });
    res.location(`/api/claims/${claim.id}`).status(201).json(claim);
  } catch (error) {
    next(error);
  }
});

app.param("id", (_req, res, next, id: string) => {
  if (!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id)) {
    res.status(400).json({ error: "Identifiant de sinistre invalide" });
    return;
  }
  next();
});

app.get("/api/claims/:id", async (req, res, next) => {
  try {
    const claim = await prisma.claim.findUnique({ where: { id: req.params.id } });
    if (!claim) res.status(404).json({ error: "Sinistre introuvable" });
    else res.json(claim);
  } catch (error) {
    next(error);
  }
});

app.get("/api/claims/:id/history", async (req, res, next) => {
  try {
    const claim = await prisma.claim.findUnique({
      where: { id: req.params.id },
      select: { history: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
    });
    if (!claim) res.status(404).json({ error: "Sinistre introuvable" });
    else res.json(claim.history);
  } catch (error) {
    next(error);
  }
});

const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof InvalidClaim) {
    res.status(400).json({ error: error.message });
  } else if (error.status >= 400 && error.status < 500) {
    res.status(error.status).json({ error: "Corps de requête invalide" });
  } else {
    console.error(error);
    res.status(500).json({ error: "Erreur interne" });
  }
};
app.use(handleError);

app.listen(port, "0.0.0.0", () => {
  console.log(`claim-service écoute sur le port ${port}`);
});
