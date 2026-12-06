-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('COD', 'VNPAY');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('UNPAID', 'PAID', 'REFUNDED');

-- CreateEnum
CREATE TYPE "SubOrderStatus" AS ENUM ('PENDING_PAYMENT', 'PENDING', 'CONFIRMED', 'SHIPPING', 'DELIVERED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CancelledBy" AS ENUM ('BUYER', 'SELLER', 'SYSTEM', 'ADMIN');

-- CreateTable
CREATE TABLE "orders" (
    "id_order" SERIAL NOT NULL,
    "order_code" VARCHAR(20) NOT NULL,
    "id_user" INTEGER NOT NULL,
    "receiver_name" VARCHAR(100) NOT NULL,
    "receiver_phone" VARCHAR(15) NOT NULL,
    "shipping_address" VARCHAR(500) NOT NULL,
    "note" VARCHAR(500),
    "payment_method" "PaymentMethod" NOT NULL,
    "payment_status" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',
    "payment_expires_at" TIMESTAMP(3),
    "paid_at" TIMESTAMP(3),
    "items_total" DECIMAL(15,0) NOT NULL,
    "shipping_fee_total" DECIMAL(15,0) NOT NULL,
    "discount_total" DECIMAL(15,0) NOT NULL DEFAULT 0,
    "grand_total" DECIMAL(15,0) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id_order")
);

-- CreateTable
CREATE TABLE "sub_orders" (
    "id_sub_order" SERIAL NOT NULL,
    "sub_order_code" VARCHAR(24) NOT NULL,
    "id_order" INTEGER NOT NULL,
    "id_shop" INTEGER NOT NULL,
    "status" "SubOrderStatus" NOT NULL,
    "items_total" DECIMAL(15,0) NOT NULL,
    "shipping_fee" DECIMAL(15,0) NOT NULL,
    "shop_discount" DECIMAL(15,0) NOT NULL DEFAULT 0,
    "commission_amount" DECIMAL(15,0) NOT NULL,
    "seller_amount" DECIMAL(15,0) NOT NULL,
    "cancel_reason" VARCHAR(500),
    "cancelled_by" "CancelledBy",
    "confirmed_at" TIMESTAMP(3),
    "shipped_at" TIMESTAMP(3),
    "delivered_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sub_orders_pkey" PRIMARY KEY ("id_sub_order")
);

-- CreateTable
CREATE TABLE "sub_order_items" (
    "id_sub_order_item" SERIAL NOT NULL,
    "id_sub_order" INTEGER NOT NULL,
    "id_sku" INTEGER NOT NULL,
    "id_product" INTEGER NOT NULL,
    "product_name" VARCHAR(200) NOT NULL,
    "sku_code" VARCHAR(50) NOT NULL,
    "size" VARCHAR(20) NOT NULL,
    "color" VARCHAR(50) NOT NULL,
    "image_url" VARCHAR(500),
    "unit_price" DECIMAL(15,0) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "line_total" DECIMAL(15,0) NOT NULL,
    "commission_rate" DECIMAL(5,2) NOT NULL,
    "commission_amount" DECIMAL(15,0) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sub_order_items_pkey" PRIMARY KEY ("id_sub_order_item")
);

-- CreateIndex
CREATE UNIQUE INDEX "orders_order_code_key" ON "orders"("order_code");

-- CreateIndex
CREATE INDEX "orders_id_user_created_at_idx" ON "orders"("id_user", "created_at");

-- CreateIndex
CREATE INDEX "orders_payment_status_payment_expires_at_idx" ON "orders"("payment_status", "payment_expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "sub_orders_sub_order_code_key" ON "sub_orders"("sub_order_code");

-- CreateIndex
CREATE INDEX "sub_orders_id_order_idx" ON "sub_orders"("id_order");

-- CreateIndex
CREATE INDEX "sub_orders_id_shop_status_created_at_idx" ON "sub_orders"("id_shop", "status", "created_at");

-- CreateIndex
CREATE INDEX "sub_order_items_id_sub_order_idx" ON "sub_order_items"("id_sub_order");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_id_user_fkey" FOREIGN KEY ("id_user") REFERENCES "users"("id_user") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sub_orders" ADD CONSTRAINT "sub_orders_id_order_fkey" FOREIGN KEY ("id_order") REFERENCES "orders"("id_order") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sub_orders" ADD CONSTRAINT "sub_orders_id_shop_fkey" FOREIGN KEY ("id_shop") REFERENCES "shops"("id_shop") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sub_order_items" ADD CONSTRAINT "sub_order_items_id_sub_order_fkey" FOREIGN KEY ("id_sub_order") REFERENCES "sub_orders"("id_sub_order") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sub_order_items" ADD CONSTRAINT "sub_order_items_id_sku_fkey" FOREIGN KEY ("id_sku") REFERENCES "skus"("id_sku") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sub_order_items" ADD CONSTRAINT "sub_order_items_id_product_fkey" FOREIGN KEY ("id_product") REFERENCES "products"("id_product") ON DELETE RESTRICT ON UPDATE CASCADE;
