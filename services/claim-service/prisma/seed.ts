import "dotenv/config";
import {
  PrismaClient,
  ClaimStatus,
  ClaimType,
} from "../src/generated/prisma/client.js";
import { PrismaPg } from "@prisma/adapter-pg";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL est obligatoire");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const policies = [
  {
    policyNumber: "POL-100001",
    holder: "Alice Martin",
    valid: true,
    expiryDate: new Date("2030-12-31"),
    coverage: {
      claimType: ClaimType.AUTO,
      covered: true,
      coverageRate: "0.9",
      deductible: "0",
      maxAmount: "20000",
    },
  },
  {
    policyNumber: "POL-100002",
    holder: "Bob Durand",
    valid: false,
    expiryDate: new Date("2020-01-01"),
    coverage: {
      claimType: ClaimType.AUTO,
      covered: true,
      coverageRate: "1",
      deductible: "0",
      maxAmount: "10000",
    },
  },
  {
    policyNumber: "POL-100003",
    holder: "Chloé Bernard",
    valid: true,
    expiryDate: new Date("2030-12-31"),
    coverage: {
      claimType: ClaimType.AUTO,
      covered: false,
      coverageRate: "0",
      deductible: "0",
      maxAmount: "0",
    },
  },
  {
    policyNumber: "POL-100004",
    holder: "David Petit",
    valid: true,
    expiryDate: new Date("2030-12-31"),
    coverage: {
      claimType: ClaimType.AUTO,
      covered: true,
      coverageRate: "0.8",
      deductible: "500",
      maxAmount: "5000",
    },
  },
] as const;

async function main() {
  for (const item of policies) {
    const policyData = {
      holder: item.holder,
      valid: item.valid,
      expiryDate: item.expiryDate,
    };

    await prisma.policy.upsert({
      where: { policyNumber: item.policyNumber },
      update: policyData,
      create: {
        policyNumber: item.policyNumber,
        ...policyData,
      },
    });

    await prisma.policyCoverage.upsert({
      where: {
        policyNumber_claimType: {
          policyNumber: item.policyNumber,
          claimType: item.coverage.claimType,
        },
      },
      update: item.coverage,
      create: {
        policyNumber: item.policyNumber,
        ...item.coverage,
      },
    });
  }

  const claimId = "00000000-0000-0000-0000-000000000001";

  const claimData = {
    customerId: "1001",
    firstName: "Alice",
    lastName: "Martin",
    email: "alice@example.test",
    policyNumber: "POL-100001",
    claimType: ClaimType.AUTO,
    claimedAmount: "3000",
    description: "Collision légère",
    status: ClaimStatus.SUBMITTED,
  };

  await prisma.claim.upsert({
    where: { id: claimId },
    update: claimData,
    create: {
      id: claimId,
      ...claimData,
      history: {
        create: {
          step: "SUBMISSION",
          status: ClaimStatus.SUBMITTED,
          comment: "Dossier de démonstration",
        },
      },
    },
  });

  console.log("Seed terminé : 4 polices et 1 sinistre de démonstration.");
}

main().finally(() => prisma.$disconnect());