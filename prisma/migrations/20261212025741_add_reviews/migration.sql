-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('VISIBLE', 'HIDDEN');

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "rating_avg" DECIMAL(3,2) NOT NULL DEFAULT 0,
ADD COLUMN     "rating_count" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "shops" ADD COLUMN     "cover_url" VARCHAR(500),
ADD COLUMN     "logo_url" VARCHAR(500);

-- CreateTable
CREATE TABLE "reviews" (
    "id_review" SERIAL NOT NULL,
    "id_sub_order_item" INTEGER NOT NULL,
    "id_product" INTEGER NOT NULL,
    "id_shop" INTEGER NOT NULL,
    "id_user" INTEGER NOT NULL,
    "rating" SMALLINT NOT NULL,
    "comment" TEXT,
    "images" TEXT[],
    "size" VARCHAR(20) NOT NULL,
    "color" VARCHAR(50) NOT NULL,
    "status" "ReviewStatus" NOT NULL DEFAULT 'VISIBLE',
    "hidden_reason" TEXT,
    "hidden_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id_review")
);

-- CreateIndex
CREATE UNIQUE INDEX "reviews_id_sub_order_item_key" ON "reviews"("id_sub_order_item");

-- CreateIndex
CREATE INDEX "reviews_id_product_status_created_at_idx" ON "reviews"("id_product", "status", "created_at");

-- CreateIndex
CREATE INDEX "reviews_id_shop_status_idx" ON "reviews"("id_shop", "status");

-- CreateIndex
CREATE INDEX "reviews_id_user_created_at_idx" ON "reviews"("id_user", "created_at");

-- CreateIndex
CREATE INDEX "reviews_status_created_at_idx" ON "reviews"("status", "created_at");

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_id_sub_order_item_fkey" FOREIGN KEY ("id_sub_order_item") REFERENCES "sub_order_items"("id_sub_order_item") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_id_product_fkey" FOREIGN KEY ("id_product") REFERENCES "products"("id_product") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_id_shop_fkey" FOREIGN KEY ("id_shop") REFERENCES "shops"("id_shop") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_id_user_fkey" FOREIGN KEY ("id_user") REFERENCES "users"("id_user") ON DELETE RESTRICT ON UPDATE CASCADE;
