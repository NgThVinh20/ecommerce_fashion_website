-- Ràng buộc CHECK (Prisma không tự sinh)
-- Số sao 1–5; tối đa 5 ảnh; ẩn thì phải có lý do (và ngược lại)
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_rating_check" CHECK ("rating" BETWEEN 1 AND 5);
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_images_check" CHECK (cardinality("images") <= 5);
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_hidden_check" CHECK (("status" = 'HIDDEN') = ("hidden_reason" IS NOT NULL));
-- Điểm trung bình 0–5, số đánh giá không âm
ALTER TABLE "products" ADD CONSTRAINT "products_rating_check" CHECK ("rating_count" >= 0 AND "rating_avg" BETWEEN 0 AND 5);
