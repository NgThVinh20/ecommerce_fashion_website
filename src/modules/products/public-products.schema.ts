// Tham số truy vấn cho các API sản phẩm công khai (khách xem, không cần đăng nhập).
import { z } from 'zod';

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
};

// newest: mới nhất | best_selling: bán chạy | price_asc / price_desc: giá tăng / giảm
export const productSortSchema = z.enum(['newest', 'best_selling', 'price_asc', 'price_desc']).default('newest');

const filterFields = {
  q: z.string().trim().min(1).max(100).optional(),            // tìm theo tên (không dấu, không phân biệt hoa thường)
  category: z.coerce.number().int().positive().optional(),    // id loại mặt hàng, gồm cả loại con
  min_price: z.coerce.number().int().min(0).optional(),       // đồng
  max_price: z.coerce.number().int().min(0).optional(),
  sort: productSortSchema,
  ...pagination,
};

const priceRangeValid = (d: { min_price?: number; max_price?: number }) =>
  d.min_price === undefined || d.max_price === undefined || d.min_price <= d.max_price;
const priceRangeMessage = { message: 'min_price phải nhỏ hơn hoặc bằng max_price', path: ['min_price'] };

// GET /products?q=&category=&shop=&min_price=&max_price=&sort=&page=&limit=
export const searchProductsQuerySchema = z
  .object({ ...filterFields, shop: z.coerce.number().int().positive().optional() })
  .refine(priceRangeValid, priceRangeMessage);

// GET /shops/:slug/products?q=&category=&min_price=&max_price=&sort=&page=&limit=
export const shopProductsQuerySchema = z.object(filterFields).refine(priceRangeValid, priceRangeMessage);

export const shopSlugParamSchema = z.object({
  slug: z.string().trim().min(1).max(120),
});

export type ProductSort = z.infer<typeof productSortSchema>;
export type SearchProductsQuery = z.infer<typeof searchProductsQuerySchema>;
export type ShopProductsQuery = z.infer<typeof shopProductsQuerySchema>;
