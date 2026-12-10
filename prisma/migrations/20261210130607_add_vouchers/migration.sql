-- CreateEnum
CREATE TYPE "VoucherScope" AS ENUM ('SHOP', 'PLATFORM');

-- CreateEnum
CREATE TYPE "DiscountType" AS ENUM ('FIXED', 'PERCENT');

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "id_platform_voucher" INTEGER;

-- AlterTable
ALTER TABLE "sub_orders" ADD COLUMN     "id_shop_voucher" INTEGER,
ADD COLUMN     "platform_discount" DECIMAL(15,0) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "vouchers" (
    "id_voucher" SERIAL NOT NULL,
    "scope" "VoucherScope" NOT NULL,
    "id_shop" INTEGER,
    "code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "discount_type" "DiscountType" NOT NULL,
    "discount_value" DECIMAL(15,0) NOT NULL,
    "max_discount" DECIMAL(15,0),
    "min_order_value" DECIMAL(15,0) NOT NULL DEFAULT 0,
    "usage_limit" INTEGER NOT NULL,
    "used_count" INTEGER NOT NULL DEFAULT 0,
    "start_at" TIMESTAMP(3) NOT NULL,
    "end_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vouchers_pkey" PRIMARY KEY ("id_voucher")
);

-- CreateTable
CREATE TABLE "voucher_usages" (
    "id_voucher_usage" SERIAL NOT NULL,
    "id_voucher" INTEGER NOT NULL,
    "id_user" INTEGER NOT NULL,
    "id_order" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "voucher_usages_pkey" PRIMARY KEY ("id_voucher_usage")
);

-- CreateIndex
CREATE UNIQUE INDEX "vouchers_code_key" ON "vouchers"("code");

-- CreateIndex
CREATE INDEX "vouchers_scope_end_at_idx" ON "vouchers"("scope", "end_at");

-- CreateIndex
CREATE INDEX "vouchers_id_shop_end_at_idx" ON "vouchers"("id_shop", "end_at");

-- CreateIndex
CREATE INDEX "voucher_usages_id_order_idx" ON "voucher_usages"("id_order");

-- CreateIndex
CREATE UNIQUE INDEX "voucher_usages_id_voucher_id_user_key" ON "voucher_usages"("id_voucher", "id_user");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_id_platform_voucher_fkey" FOREIGN KEY ("id_platform_voucher") REFERENCES "vouchers"("id_voucher") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sub_orders" ADD CONSTRAINT "sub_orders_id_shop_voucher_fkey" FOREIGN KEY ("id_shop_voucher") REFERENCES "vouchers"("id_voucher") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vouchers" ADD CONSTRAINT "vouchers_id_shop_fkey" FOREIGN KEY ("id_shop") REFERENCES "shops"("id_shop") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voucher_usages" ADD CONSTRAINT "voucher_usages_id_voucher_fkey" FOREIGN KEY ("id_voucher") REFERENCES "vouchers"("id_voucher") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voucher_usages" ADD CONSTRAINT "voucher_usages_id_user_fkey" FOREIGN KEY ("id_user") REFERENCES "users"("id_user") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voucher_usages" ADD CONSTRAINT "voucher_usages_id_order_fkey" FOREIGN KEY ("id_order") REFERENCES "orders"("id_order") ON DELETE RESTRICT ON UPDATE CASCADE;
-- Ràng buộc CHECK (Prisma không tự sinh)
-- Voucher shop phải có id_shop, voucher sàn thì không
ALTER TABLE "vouchers" ADD CONSTRAINT "vouchers_scope_shop_check" CHECK (("scope" = 'SHOP') = ("id_shop" IS NOT NULL));
-- Giá trị giảm > 0; giảm theo % thì tối đa 100
ALTER TABLE "vouchers" ADD CONSTRAINT "vouchers_discount_value_check" CHECK ("discount_value" > 0 AND ("discount_type" <> 'PERCENT' OR "discount_value" <= 100));
ALTER TABLE "vouchers" ADD CONSTRAINT "vouchers_amounts_check" CHECK ("min_order_value" >= 0 AND ("max_discount" IS NULL OR "max_discount" > 0));
-- Không bao giờ dùng quá số lượt
ALTER TABLE "vouchers" ADD CONSTRAINT "vouchers_usage_check" CHECK ("usage_limit" > 0 AND "used_count" >= 0 AND "used_count" <= "usage_limit");
ALTER TABLE "vouchers" ADD CONSTRAINT "vouchers_time_check" CHECK ("end_at" > "start_at");
-- Tổng giảm của đơn con không vượt tiền hàng
ALTER TABLE "sub_orders" ADD CONSTRAINT "sub_orders_discount_check" CHECK ("platform_discount" >= 0 AND "shop_discount" + "platform_discount" <= "items_total");