-- CreateEnum
CREATE TYPE "ClaimType" AS ENUM ('AUTO', 'HOME', 'HEALTH', 'TRAVEL');

-- CreateEnum
CREATE TYPE "FraudRisk" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "ClaimStatus" AS ENUM ('SUBMITTED', 'REJECTED_IDENTITY', 'REJECTED_POLICY', 'REJECTED_FRAUD_RISK', 'AWAITING_DOCUMENTS', 'SUSPENDED', 'REJECTED_DOCUMENTS', 'REJECTED_EXPERT', 'REJECTED_PAYMENT', 'APPROVED', 'PAID');

-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('PENDING', 'VALID', 'INVALID', 'MISSING');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'AUTHORIZED', 'REJECTED', 'PAID');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('EMAIL');

-- CreateTable
CREATE TABLE "claims" (
    "id" UUID NOT NULL,
    "customerId" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "policyNumber" TEXT NOT NULL,
    "claimType" "ClaimType" NOT NULL,
    "claimedAmount" DECIMAL(12,2) NOT NULL,
    "description" VARCHAR(500) NOT NULL,
    "status" "ClaimStatus" NOT NULL DEFAULT 'SUBMITTED',
    "fraudRisk" "FraudRisk",
    "fraudScore" INTEGER,
    "payableAmount" DECIMAL(12,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "claims_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "claim_history" (
    "id" UUID NOT NULL,
    "claimId" UUID NOT NULL,
    "step" TEXT NOT NULL,
    "status" "ClaimStatus" NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "claim_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "policies" (
    "policyNumber" TEXT NOT NULL,
    "holder" TEXT NOT NULL,
    "valid" BOOLEAN NOT NULL DEFAULT true,
    "expiryDate" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "policies_pkey" PRIMARY KEY ("policyNumber")
);

-- CreateTable
CREATE TABLE "policy_coverages" (
    "id" UUID NOT NULL,
    "policyNumber" TEXT NOT NULL,
    "claimType" "ClaimType" NOT NULL,
    "covered" BOOLEAN NOT NULL DEFAULT true,
    "coverageRate" DECIMAL(5,4) NOT NULL,
    "deductible" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "maxAmount" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "policy_coverages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL,
    "claimId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "fileName" TEXT,
    "mimeType" TEXT,
    "size" INTEGER,
    "status" "DocumentStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "claimId" UUID NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "iban" TEXT NOT NULL,
    "authorized" BOOLEAN NOT NULL DEFAULT false,
    "transactionId" TEXT,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "claimId" UUID NOT NULL,
    "channel" "NotificationChannel" NOT NULL DEFAULT 'EMAIL',
    "template" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "claims_customerId_idx" ON "claims"("customerId");

-- CreateIndex
CREATE INDEX "claims_policyNumber_idx" ON "claims"("policyNumber");

-- CreateIndex
CREATE INDEX "claim_history_claimId_idx" ON "claim_history"("claimId");

-- CreateIndex
CREATE UNIQUE INDEX "policy_coverages_policyNumber_claimType_key" ON "policy_coverages"("policyNumber", "claimType");

-- CreateIndex
CREATE INDEX "documents_claimId_idx" ON "documents"("claimId");

-- CreateIndex
CREATE UNIQUE INDEX "payments_claimId_key" ON "payments"("claimId");

-- CreateIndex
CREATE UNIQUE INDEX "payments_transactionId_key" ON "payments"("transactionId");

-- CreateIndex
CREATE INDEX "notifications_claimId_idx" ON "notifications"("claimId");

-- AddForeignKey
ALTER TABLE "claim_history" ADD CONSTRAINT "claim_history_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policy_coverages" ADD CONSTRAINT "policy_coverages_policyNumber_fkey" FOREIGN KEY ("policyNumber") REFERENCES "policies"("policyNumber") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;
