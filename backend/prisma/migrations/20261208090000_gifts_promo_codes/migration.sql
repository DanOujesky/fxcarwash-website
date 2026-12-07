-- CreateEnum
CREATE TYPE "PromoType" AS ENUM ('DISCOUNT_PERCENT', 'BONUS_PERCENT');

-- CreateEnum
CREATE TYPE "PromoScope" AS ENUM ('ALL', 'NEW_CARD', 'TOPUP');

-- AlterTable
ALTER TABLE "Card" ADD COLUMN     "claimCode" TEXT,
ADD COLUMN     "giftFrom" TEXT,
ADD COLUMN     "giftMessage" TEXT,
ADD COLUMN     "giftOrderId" TEXT,
ADD COLUMN     "giftTo" TEXT;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "promoCodeId" TEXT,
ADD COLUMN     "promoCodeText" TEXT,
ADD COLUMN     "promoDiscount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "giftFrom" TEXT,
ADD COLUMN     "giftMessage" TEXT,
ADD COLUMN     "giftTo" TEXT;

-- CreateTable
CREATE TABLE "PromoCode" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "type" "PromoType" NOT NULL,
    "value" INTEGER NOT NULL,
    "appliesTo" "PromoScope" NOT NULL DEFAULT 'ALL',
    "minTotal" INTEGER,
    "maxUses" INTEGER,
    "onePerUser" BOOLEAN NOT NULL DEFAULT true,
    "validFrom" TIMESTAMP(3),
    "validTo" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PromoCode_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PromoCode_code_key" ON "PromoCode"("code");

-- CreateIndex
CREATE INDEX "Order_promoCodeId_idx" ON "Order"("promoCodeId");

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_promoCodeId_fkey" FOREIGN KEY ("promoCodeId") REFERENCES "PromoCode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

