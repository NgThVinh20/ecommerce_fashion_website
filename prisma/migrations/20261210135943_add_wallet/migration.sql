-- CreateEnum
CREATE TYPE "LedgerBucket" AS ENUM ('PENDING', 'AVAILABLE');

-- CreateEnum
CREATE TYPE "LedgerType" AS ENUM ('ORDER_DELIVERED', 'ORDER_COMPLETED', 'WITHDRAWAL', 'WITHDRAWAL_FEE', 'WITHDRAWAL_REVERSAL', 'FEE_REVERSAL');

-- CreateEnum
CREATE TYPE "WithdrawalStatus" AS ENUM ('PENDING', 'PAID', 'REJECTED', 'CANCELLED');

-- CreateTable
CREATE TABLE "ledger_entries" (
    "id_ledger_entry" SERIAL NOT NULL,
    "id_shop" INTEGER NOT NULL,
    "type" "LedgerType" NOT NULL,
    "bucket" "LedgerBucket" NOT NULL,
    "amount" DECIMAL(15,0) NOT NULL,
    "balance_after" DECIMAL(15,0) NOT NULL,
    "id_sub_order" INTEGER,
    "id_withdrawal" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_entries_pkey" PRIMARY KEY ("id_ledger_entry")
);

-- CreateTable
CREATE TABLE "withdrawals" (
    "id_withdrawal" SERIAL NOT NULL,
    "id_shop" INTEGER NOT NULL,
    "amount" DECIMAL(15,0) NOT NULL,
    "fee" DECIMAL(15,0) NOT NULL DEFAULT 0,
    "status" "WithdrawalStatus" NOT NULL DEFAULT 'PENDING',
    "bank_name" VARCHAR(100) NOT NULL,
    "bank_account_number" VARCHAR(20) NOT NULL,
    "bank_account_name" VARCHAR(100) NOT NULL,
    "transfer_ref" VARCHAR(100),
    "reject_reason" VARCHAR(500),
    "processed_by" INTEGER,
    "processed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "withdrawals_pkey" PRIMARY KEY ("id_withdrawal")
);

-- CreateIndex
CREATE INDEX "ledger_entries_id_shop_created_at_idx" ON "ledger_entries"("id_shop", "created_at");

-- CreateIndex
CREATE INDEX "ledger_entries_id_withdrawal_idx" ON "ledger_entries"("id_withdrawal");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_entries_id_sub_order_type_bucket_key" ON "ledger_entries"("id_sub_order", "type", "bucket");

-- CreateIndex
CREATE INDEX "withdrawals_id_shop_created_at_idx" ON "withdrawals"("id_shop", "created_at");

-- CreateIndex
CREATE INDEX "withdrawals_status_created_at_idx" ON "withdrawals"("status", "created_at");

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_id_shop_fkey" FOREIGN KEY ("id_shop") REFERENCES "shops"("id_shop") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_id_sub_order_fkey" FOREIGN KEY ("id_sub_order") REFERENCES "sub_orders"("id_sub_order") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_id_withdrawal_fkey" FOREIGN KEY ("id_withdrawal") REFERENCES "withdrawals"("id_withdrawal") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "withdrawals" ADD CONSTRAINT "withdrawals_id_shop_fkey" FOREIGN KEY ("id_shop") REFERENCES "shops"("id_shop") ON DELETE RESTRICT ON UPDATE CASCADE;
-- Ràng buộc CHECK (Prisma không tự sinh)
-- Bút toán phải có số tiền khác 0; số dư sau bút toán không âm
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_amount_check" CHECK ("amount" <> 0 AND "balance_after" >= 0);
-- Lệnh rút: số tiền > 0, phí ≥ 0
ALTER TABLE "withdrawals" ADD CONSTRAINT "withdrawals_amount_check" CHECK ("amount" > 0 AND "fee" >= 0);