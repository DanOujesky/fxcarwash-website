-- CreateEnum
CREATE TYPE "ShippingStatus" AS ENUM ('NOT_REQUIRED', 'PENDING', 'SHIPPED', 'READY_FOR_PICKUP', 'DELIVERED');

-- CreateEnum
CREATE TYPE "FulfillmentStatus" AS ENUM ('PENDING', 'DONE', 'FAILED');

-- CreateEnum
CREATE TYPE "CreditLogType" AS ENUM ('ORDER', 'MANUAL', 'TRANSFER');

-- AlterTable
ALTER TABLE "CreditLog" ADD COLUMN     "actorId" TEXT,
ADD COLUMN     "reason" TEXT,
ADD COLUMN     "type" "CreditLogType" NOT NULL DEFAULT 'ORDER',
ALTER COLUMN "orderId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "News" ADD COLUMN     "isDraft" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "publishAt" TIMESTAMP(3),
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "adminNote" TEXT,
ADD COLUMN     "customerEmail" TEXT,
ADD COLUMN     "customerFirstName" TEXT,
ADD COLUMN     "customerLastName" TEXT,
ADD COLUMN     "deliveredAt" TIMESTAMP(3),
ADD COLUMN     "invoiceIssuedAt" TIMESTAMP(3),
ADD COLUMN     "invoicePdf" BYTEA,
ADD COLUMN     "readyAt" TIMESTAMP(3),
ADD COLUMN     "refundedAmount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "shippedAt" TIMESTAMP(3),
ADD COLUMN     "shippingStatus" "ShippingStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
ADD COLUMN     "stripePaymentIntent" TEXT,
ADD COLUMN     "trackingNumber" TEXT;

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "assignedCards" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "fulfilledQuantity" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "fulfillment" "FulfillmentStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "fulfillmentAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "fulfillmentError" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "marketingConsent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "resetAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "tokenVersion" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "CreditNote" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "numberCount" INTEGER NOT NULL,
    "orderId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "stripeRefundId" TEXT,
    "pdf" BYTEA,
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreditNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "actorEmail" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT,
    "entityId" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Announcement" (
    "id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "linkUrl" TEXT,
    "linkLabel" TEXT,
    "variant" TEXT NOT NULL DEFAULT 'info',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Announcement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CreditNote_number_key" ON "CreditNote"("number");

-- CreateIndex
CREATE INDEX "CreditNote_orderId_idx" ON "CreditNote"("orderId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- AddForeignKey
ALTER TABLE "CreditNote" ADD CONSTRAINT "CreditNote_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Data backfill
-- ---------------------------------------------------------------------------

-- Historické zaplacené objednávky považujeme za vyřízené
UPDATE "OrderItem" oi SET "fulfillment" = 'DONE', "fulfilledQuantity" = oi."quantity"
FROM "Order" o WHERE oi."orderId" = o."id" AND o."status" <> 'PENDING';

-- Snapshot zákazníka na objednávce (faktury zůstanou správné i po anonymizaci účtu)
UPDATE "Order" o SET "customerFirstName" = u."firstName", "customerLastName" = u."lastName", "customerEmail" = u."email"
FROM "User" u WHERE o."userId" = u."id";

-- Stav doručení u objednávek s fyzickou kartou
UPDATE "Order" o SET "shippingStatus" = CASE WHEN o."createdAt" > NOW() - INTERVAL '14 days' THEN 'PENDING'::"ShippingStatus" ELSE 'DELIVERED'::"ShippingStatus" END
WHERE EXISTS (SELECT 1 FROM "OrderItem" oi WHERE oi."orderId" = o."id" AND oi."delivery" = true);

-- E-maily na malá písmena (pokud tím nevznikne duplicita)
UPDATE "User" u SET "email" = LOWER(TRIM(u."email"))
WHERE u."email" <> LOWER(TRIM(u."email"))
  AND NOT EXISTS (SELECT 1 FROM "User" u2 WHERE u2."email" = LOWER(TRIM(u."email")) AND u2."id" <> u."id");
