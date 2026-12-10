-- CreateEnum
CREATE TYPE "RefundStatus" AS ENUM ('NONE', 'REQUESTED', 'APPROVED', 'PROCESSING', 'REFUNDED', 'FAILED', 'REJECTED');

-- CreateEnum
CREATE TYPE "PaymentTxnStatus" AS ENUM ('PENDING', 'SUCCESS', 'FAILED');

-- CreateEnum
CREATE TYPE "RefundTxnStatus" AS ENUM ('PROCESSING', 'SUCCESS', 'FAILED');

-- AlterTable
ALTER TABLE "sub_orders" ADD COLUMN     "refund_reject_reason" VARCHAR(500),
ADD COLUMN     "refund_status" "RefundStatus" NOT NULL DEFAULT 'NONE',
ADD COLUMN     "refunded_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "payments" (
    "id_payment" SERIAL NOT NULL,
    "id_order" INTEGER NOT NULL,
    "provider" "PaymentMethod" NOT NULL,
    "txn_ref" VARCHAR(40) NOT NULL,
    "amount" DECIMAL(15,0) NOT NULL,
    "status" "PaymentTxnStatus" NOT NULL DEFAULT 'PENDING',
    "vnp_transaction_no" VARCHAR(30),
    "bank_code" VARCHAR(20),
    "response_code" VARCHAR(5),
    "vnp_create_date" VARCHAR(14) NOT NULL,
    "pay_date" TIMESTAMP(3),
    "raw_ipn" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id_payment")
);

-- CreateTable
CREATE TABLE "refunds" (
    "id_refund" SERIAL NOT NULL,
    "id_sub_order" INTEGER NOT NULL,
    "id_payment" INTEGER NOT NULL,
    "amount" DECIMAL(15,0) NOT NULL,
    "transaction_type" VARCHAR(2) NOT NULL,
    "request_id" VARCHAR(32) NOT NULL,
    "status" "RefundTxnStatus" NOT NULL DEFAULT 'PROCESSING',
    "created_by" VARCHAR(50) NOT NULL,
    "response_code" VARCHAR(5),
    "message" VARCHAR(255),
    "vnp_transaction_no" VARCHAR(30),
    "raw_response" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "refunds_pkey" PRIMARY KEY ("id_refund")
);

-- CreateIndex
CREATE UNIQUE INDEX "payments_txn_ref_key" ON "payments"("txn_ref");

-- CreateIndex
CREATE INDEX "payments_id_order_idx" ON "payments"("id_order");

-- CreateIndex
CREATE UNIQUE INDEX "refunds_request_id_key" ON "refunds"("request_id");

-- CreateIndex
CREATE INDEX "refunds_id_sub_order_idx" ON "refunds"("id_sub_order");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_id_order_fkey" FOREIGN KEY ("id_order") REFERENCES "orders"("id_order") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_id_sub_order_fkey" FOREIGN KEY ("id_sub_order") REFERENCES "sub_orders"("id_sub_order") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_id_payment_fkey" FOREIGN KEY ("id_payment") REFERENCES "payments"("id_payment") ON DELETE RESTRICT ON UPDATE CASCADE;
-- Ràng buộc CHECK (Prisma không tự sinh)
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_check" CHECK ("amount" > 0);
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_amount_check" CHECK ("amount" > 0);
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_transaction_type_check" CHECK ("transaction_type" IN ('02', '03'));