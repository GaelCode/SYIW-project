import { createServer } from "node:http";
import { pool } from "./db.js";

const port = Number(process.env.PORT ?? 3002);

const server = createServer(async (request, response) => {
  response.setHeader("Content-Type", "application/json");

  if (request.method === "GET" && request.url?.split("?")[0] === "/health") {
    response.writeHead(200);
    response.end(JSON.stringify({ status: "ok" }));
    return;
  }

  const path = request.url?.split("?")[0] ?? "";

  const coverageMatch = /^\/api\/policies\/([^/]+)\/coverage$/.exec(path);

  if (request.method === "GET" && coverageMatch) {
    const policyNumber = coverageMatch[1];
    const params = new URLSearchParams(request.url?.split("?")[1]);
    const claimType = params.get("claimType") ?? "";
    const amount = params.get("amount") ?? "";

    if (!["AUTO", "HOME", "HEALTH", "TRAVEL"].includes(claimType)) {
      response.writeHead(400);
      response.end(JSON.stringify({ error: "Type de sinistre invalide" }));
      return;
    }

    if (!/^\d{1,10}(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
      response.writeHead(400);
      response.end(JSON.stringify({ error: "Montant invalide" }));
      return;
    }

    try {
      const result = await pool.query(
        `SELECT
          p."policyNumber",
          p.valid AND p."expiryDate" >= CURRENT_DATE AS "policyValid",
          COALESCE(c.covered, false) AS "typeCovered",
          c."maxAmount",
          c."coverageRate",
          c.deductible,
          CASE
            WHEN p.valid AND p."expiryDate" >= CURRENT_DATE AND c.covered
            THEN LEAST($3::numeric, c."maxAmount")
            ELSE 0
          END AS "eligibleAmount"
        FROM policies p
        LEFT JOIN policy_coverages c
          ON c."policyNumber" = p."policyNumber" AND c."claimType" = $2
        WHERE p."policyNumber" = $1`,
        [policyNumber, claimType, amount],
      );

      const coverage = result.rows[0];
      if (!coverage) {
        response.writeHead(404);
        response.end(JSON.stringify({ error: "Police introuvable" }));
        return;
      }

      response.writeHead(200);
      response.end(JSON.stringify(coverage));
    } catch (error) {
      console.error("Erreur de vérification de la couverture", error);
      response.writeHead(500);
      response.end(JSON.stringify({ error: "Erreur interne" }));
    }
    return;
  }

  const match = /^\/api\/policies\/([^/]+)$/.exec(path);

  if (request.method === "GET" && match) {
    const policyNumber = match[1];

    try {
      const result = await pool.query(
        'SELECT "policyNumber", holder, valid, "expiryDate" FROM policies WHERE "policyNumber" = $1',
        [policyNumber],
      );

      const policy = result.rows[0];
      if (!policy) {
        response.writeHead(404);
        response.end(JSON.stringify({ error: "Police introuvable" }));
        return;
      }

      response.writeHead(200);
      response.end(JSON.stringify(policy));
    } catch (error) {
      console.error("Erreur de lecture du contrat", error);
      response.writeHead(500);
      response.end(JSON.stringify({ error: "Erreur interne" }));
    }
    return;
  }

  response.writeHead(404);
  response.end(JSON.stringify({ error: "Route introuvable" }));
});

server.listen(port, "0.0.0.0", () => {
  console.log(`policy-service écoute sur le port ${port}`);
});
