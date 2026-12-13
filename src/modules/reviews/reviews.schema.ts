// Đánh giá sản phẩm: người mua viết sau khi đơn con hoàn tất, khách xem công khai, admin ẩn đánh giá vi phạm.
import { z } from 'zod';
import { DATE_RANGE_MESSAGE, dateRangeFields, dateRangeValid, shopQueryField } from '../../lib/filters';

export const MAX_REVIEW_IMAGES = 5;

const pagination = (defaultLimit: number) => ({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(defaultLimit),
});

const ratingField = z.coerce.number().int().min(1).max(5);

// Gửi dạng multipart/form-data (kèm ảnh "images", tối đa 5) nên số phải ép kiểu từ chuỗi
export const createReviewSchema = z.object({
  id_sub_order_item: z.coerce.number().int().positive(),
  rating: ratingField,
  comment: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .transform((v) => v || undefined), // chuỗi rỗng = không bình luận
});

// Người mua: danh sách chờ đánh giá / đánh giá của tôi
export const myReviewsQuerySchema = z.object(pagination(10));

// Khách xem đánh giá của một sản phẩm
export const productReviewsQuerySchema = z.object({
  rating: ratingField.optional(),
  has_images: z.enum(['true', 'false']).optional(), // chỉ lấy đánh giá có ảnh
  ...pagination(10),
});

// Admin
export const adminListReviewsQuerySchema = z
  .object({
    status: z.enum(['VISIBLE', 'HIDDEN']).optional(),
    rating: ratingField.optional(),
    q: z.string().trim().min(1).max(100).optional(), // tìm theo tên sản phẩm
    shop_q: shopQueryField.optional(),                // tìm theo tên shop
    shop: z.coerce.number().int().positive().optional(), // id_shop
    ...dateRangeFields,                               // ngày viết đánh giá: from / to (yyyy-mm-dd)
    ...pagination(20),
  })
  .refine(dateRangeValid, DATE_RANGE_MESSAGE);

export const hideReviewSchema = z.object({
  reason: z.string().trim().min(5).max(500),
});

export const reviewIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type MyReviewsQuery = z.infer<typeof myReviewsQuerySchema>;
export type ProductReviewsQuery = z.infer<typeof productReviewsQuerySchema>;
export type AdminListReviewsQuery = z.infer<typeof adminListReviewsQuerySchema>;
