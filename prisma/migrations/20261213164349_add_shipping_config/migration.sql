-- CreateEnum
CREATE TYPE "GoodsType" AS ENUM ('NORMAL', 'FRAGILE', 'BULKY');

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "goods_type" "GoodsType" NOT NULL DEFAULT 'NORMAL',
ADD COLUMN     "height_cm" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "length_cm" INTEGER NOT NULL DEFAULT 25,
ADD COLUMN     "weight_g" INTEGER NOT NULL DEFAULT 300,
ADD COLUMN     "width_cm" INTEGER NOT NULL DEFAULT 20;

-- AlterTable
ALTER TABLE "shops" ADD COLUMN     "pickup_address" VARCHAR(255),
ADD COLUMN     "pickup_contact_name" VARCHAR(100),
ADD COLUMN     "pickup_note" VARCHAR(255),
ADD COLUMN     "pickup_phone" VARCHAR(15),
ADD COLUMN     "pickup_province" VARCHAR(50);

-- AlterTable
ALTER TABLE "sub_orders" ADD COLUMN     "est_days_max" SMALLINT,
ADD COLUMN     "est_days_min" SMALLINT,
ADD COLUMN     "goods_type" "GoodsType",
ADD COLUMN     "id_shipping_method" INTEGER,
ADD COLUMN     "parcel_chargeable_g" INTEGER,
ADD COLUMN     "parcel_height_cm" INTEGER,
ADD COLUMN     "parcel_length_cm" INTEGER,
ADD COLUMN     "parcel_weight_g" INTEGER,
ADD COLUMN     "parcel_width_cm" INTEGER,
ADD COLUMN     "pickup_address" VARCHAR(300),
ADD COLUMN     "pickup_name" VARCHAR(100),
ADD COLUMN     "pickup_phone" VARCHAR(15),
ADD COLUMN     "shipping_method_name" VARCHAR(100);

-- CreateTable
CREATE TABLE "shipping_methods" (
    "id_shipping_method" SERIAL NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(255),
    "base_fee" DECIMAL(15,0) NOT NULL,
    "base_weight_g" INTEGER NOT NULL DEFAULT 1000,
    "extra_fee_per_500g" DECIMAL(15,0) NOT NULL DEFAULT 0,
    "fragile_surcharge" DECIMAL(15,0) NOT NULL DEFAULT 0,
    "bulky_surcharge" DECIMAL(15,0) NOT NULL DEFAULT 0,
    "max_weight_g" INTEGER NOT NULL DEFAULT 30000,
    "est_days_min" SMALLINT NOT NULL DEFAULT 2,
    "est_days_max" SMALLINT NOT NULL DEFAULT 4,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shipping_methods_pkey" PRIMARY KEY ("id_shipping_method")
);

-- CreateIndex
CREATE UNIQUE INDEX "shipping_methods_code_key" ON "shipping_methods"("code");

-- AddForeignKey
ALTER TABLE "sub_orders" ADD CONSTRAINT "sub_orders_id_shipping_method_fkey" FOREIGN KEY ("id_shipping_method") REFERENCES "shipping_methods"("id_shipping_method") ON DELETE RESTRICT ON UPDATE CASCADE;
