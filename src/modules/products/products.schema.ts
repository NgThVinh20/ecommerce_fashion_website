// Tham số truy vấn cho các API sản phẩm công khai (khách xem, không cần đăng nhập).
import { z } from 'zod';
import { PROVINCES } from '../../lib/provinces';

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
};


export const productSortSchema = z.enum(['newest', 'best_selling', 'price_asc', 'price_desc']).default('newest');

const filterFields = {
  q: z.string().trim().min(1).max(100).optional(),            
  category: z.coerce.number().int().positive().optional(),   
  min_price: z.coerce.number().int().min(0).optional(),       
  max_price: z.coerce.number().int().min(0).optional(),
  min_rating: z.coerce.number().int().min(1).max(5).optional(), // chỉ sản phẩm có điểm đánh giá từ mức này trở lên
  sort: productSortSchema,
  ...pagination,
};

const priceRangeValid = (d: { min_price?: number; max_price?: number }) =>
  d.min_price === undefined || d.max_price === undefined || d.min_price <= d.max_price;
const priceRangeMessage = { message: 'min_price phải nhỏ hơn hoặc bằng max_price', path: ['min_price'] };


export const searchProductsQuerySchema = z
  .object({
    ...filterFields,
    shop: z.coerce.number().int().positive().optional(),
    province: z.enum(PROVINCES, { message: 'Tỉnh/thành không hợp lệ' }).optional(), // chỉ sản phẩm của shop ở tỉnh/thành này
  })
  .refine(priceRangeValid, priceRangeMessage);


export const shopProductsQuerySchema = z
  .object({ ...filterFields, shop_category: z.coerce.number().int().positive().optional() }) // id danh mục shop
  .refine(priceRangeValid, priceRangeMessage);

// id sản phẩm (:id): dùng chung cho công khai, người bán và admin
export const productIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const shopSlugParamSchema = z.object({
  slug: z.string().trim().min(1).max(120),
});

export type ProductSort = z.infer<typeof productSortSchema>;
export type SearchProductsQuery = z.infer<typeof searchProductsQuerySchema>;
export type ShopProductsQuery = z.infer<typeof shopProductsQuerySchema>;
