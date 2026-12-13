-- CreateTable
CREATE TABLE "shop_identities" (
    "id_shop" INTEGER NOT NULL,
    "cccd_number_enc" TEXT NOT NULL,
    "cccd_last4" VARCHAR(4) NOT NULL,
    "front_public_id" VARCHAR(255) NOT NULL,
    "front_mime" VARCHAR(20) NOT NULL,
    "back_public_id" VARCHAR(255) NOT NULL,
    "back_mime" VARCHAR(20) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shop_identities_pkey" PRIMARY KEY ("id_shop")
);

-- AddForeignKey
ALTER TABLE "shop_identities" ADD CONSTRAINT "shop_identities_id_shop_fkey" FOREIGN KEY ("id_shop") REFERENCES "shops"("id_shop") ON DELETE CASCADE ON UPDATE CASCADE;
