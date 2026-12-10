/*
  Warnings:

  - A unique constraint covering the columns `[tracking_code]` on the table `sub_orders` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterEnum
ALTER TYPE "SubOrderStatus" ADD VALUE 'RETURNED';

-- AlterTable
ALTER TABLE "sub_orders" ADD COLUMN     "return_reason" VARCHAR(500),
ADD COLUMN     "returned_at" TIMESTAMP(3),
ADD COLUMN     "tracking_code" VARCHAR(20);

-- CreateIndex
CREATE UNIQUE INDEX "sub_orders_tracking_code_key" ON "sub_orders"("tracking_code");

-- CreateIndex
CREATE INDEX "sub_orders_status_delivered_at_idx" ON "sub_orders"("status", "delivered_at");
