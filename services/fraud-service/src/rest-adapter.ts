import { createServer } from "node:http";
import { status, type ServiceError } from "@grpc/grpc-js";
import { fraudClient } from "./fraud-client.js";

const port = Number(process.env.REST_PORT ?? 3004);

createServer(async (req, res) => {
  function send(code: number, body: unknown) {
    res.writeHead(code, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  }

  if (req.method !== "POST" || req.url !== "/api/fraud/evaluate") {
    send(404, { error: "Route introuvable" });
    return;
  }

  try {
    let raw = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 16_384) {
        send(413, { error: "Requête trop volumineuse" });
        return;
      }
    }

    const { claimId, claimType, claimedAmount } = JSON.parse(raw) ?? {};
    if (typeof claimId !== "string" || typeof claimType !== "string"
        || typeof claimedAmount !== "string"
        || !/^\d{1,10}(\.\d{1,2})?$/.test(claimedAmount)) {
      send(400, { error: "Fournir claimId, claimType et un montant en euros, par exemple \"3000.00\"" });
      return;
    }

    const [euros, fraction = ""] = claimedAmount.split(".");
    const claimedAmountCents = String(BigInt(euros + fraction.padEnd(2, "0")));

    fraudClient.evaluateFraud(
      { claimId, claimType, claimedAmountCents },
      { deadline: Date.now() + 3000 },
      (error: ServiceError | null, result: unknown) => {
        if (error) {
          if (error.code === status.INVALID_ARGUMENT) {
            send(400, { error: error.details });
          } else {
            send(502, { error: "Échec de l’appel au service gRPC" });
          }
          return;
        }
        send(200, result);
      },
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      send(400, { error: "JSON invalide" });
    } else {
      console.error(error);
      send(500, { error: "Erreur interne" });
    }
  }
}).listen(port, () => {
  console.log(`Adaptateur REST en écoute sur le port ${port}`);
});