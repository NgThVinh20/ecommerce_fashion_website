-- CreateTable
CREATE TABLE "cart_items" (
    "id_cart_item" SERIAL NOT NULL,
    "id_user" INTEGER NOT NULL,
    "id_sku" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cart_items_pkey" PRIMARY KEY ("id_cart_item")
);

-- CreateIndex
CREATE UNIQUE INDEX "cart_items_id_user_id_sku_key" ON "cart_items"("id_user", "id_sku");

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_id_user_fkey" FOREIGN KEY ("id_user") REFERENCES "users"("id_user") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_id_sku_fkey" FOREIGN KEY ("id_sku") REFERENCES "skus"("id_sku") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_quantity_check" CHECK ("quantity" > 0);