-- CreateTable
CREATE TABLE "shop_categories" (
    "id_shop_category" SERIAL NOT NULL,
    "id_shop" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_visible" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shop_categories_pkey" PRIMARY KEY ("id_shop_category")
);

-- CreateTable
CREATE TABLE "product_shop_categories" (
    "id_product" INTEGER NOT NULL,
    "id_shop_category" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_shop_categories_pkey" PRIMARY KEY ("id_product","id_shop_category")
);

-- CreateIndex
CREATE INDEX "shop_categories_id_shop_sort_order_idx" ON "shop_categories"("id_shop", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "shop_categories_id_shop_name_key" ON "shop_categories"("id_shop", "name");

-- CreateIndex
CREATE INDEX "product_shop_categories_id_shop_category_idx" ON "product_shop_categories"("id_shop_category");

-- AddForeignKey
ALTER TABLE "shop_categories" ADD CONSTRAINT "shop_categories_id_shop_fkey" FOREIGN KEY ("id_shop") REFERENCES "shops"("id_shop") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_shop_categories" ADD CONSTRAINT "product_shop_categories_id_product_fkey" FOREIGN KEY ("id_product") REFERENCES "products"("id_product") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_shop_categories" ADD CONSTRAINT "product_shop_categories_id_shop_category_fkey" FOREIGN KEY ("id_shop_category") REFERENCES "shop_categories"("id_shop_category") ON DELETE CASCADE ON UPDATE CASCADE;
