import * as grpc from "@grpc/grpc-js";
import { loadSync } from "@grpc/proto-loader";
import { fileURLToPath } from "node:url";

const protoPath = fileURLToPath(new URL("../fraud.proto", import.meta.url));
const definition = loadSync(protoPath, { longs: String, enums: String });
const fraud = grpc.loadPackageDefinition(definition).fraud as grpc.GrpcObject;
const FraudClient = fraud.FraudService as grpc.ServiceClientConstructor;

export const fraudClient = new FraudClient(
  process.env.FRAUD_GRPC_ADDRESS ?? "127.0.0.1:50051",
  grpc.credentials.createInsecure(),
);