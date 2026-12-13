-- AlterTable
ALTER TABLE "shops" ADD COLUMN     "province" VARCHAR(50);

-- CreateIndex
CREATE INDEX "shops_province_idx" ON "shops"("province");
