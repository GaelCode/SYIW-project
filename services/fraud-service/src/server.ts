import * as grpc from "@grpc/grpc-js";
import { loadSync } from "@grpc/proto-loader";
import { fileURLToPath } from "node:url";

const protoPath = fileURLToPath(new URL("../fraud.proto", import.meta.url));
const definition = loadSync(protoPath, { longs: String, enums: String });
const fraud = grpc.loadPackageDefinition(definition).fraud as grpc.GrpcObject;
const fraudService = fraud.FraudService as grpc.ServiceClientConstructor;

type FraudRequest = {
  claimId?: string;
  claimType?: string;
  claimedAmountCents?: string;
};

type FraudResponse = {
  fraudScore: number;
  fraudRisk: "LOW" | "MEDIUM" | "HIGH";
};

const evaluateFraud: grpc.handleUnaryCall<FraudRequest, FraudResponse> = (call, callback) => {
  const { claimId, claimType, claimedAmountCents } = call.request;
  const amount = Number(claimedAmountCents);

  if (!claimId?.trim() || !["AUTO", "HOME", "HEALTH", "TRAVEL"].includes(claimType ?? "")
      || !Number.isSafeInteger(amount) || amount <= 0) {
    callback({
      code: grpc.status.INVALID_ARGUMENT,
      details: "Identifiant, type de sinistre ou montant en centimes invalide",
    });
    return;
  }

  if (amount >= 2_000_000) {
    callback(null, { fraudScore: 90, fraudRisk: "HIGH" });
  } else if (amount >= 500_000) {
    callback(null, { fraudScore: 50, fraudRisk: "MEDIUM" });
  } else {
    callback(null, { fraudScore: 20, fraudRisk: "LOW" });
  }
};

const server = new grpc.Server();
server.addService(fraudService.service, { evaluateFraud });

const port = process.env.PORT ?? "50051";
server.bindAsync(`0.0.0.0:${port}`, grpc.ServerCredentials.createInsecure(), (error) => {
  if (error) throw error;
  console.log(`fraud-service écoute sur le port ${port}`);
});