// Admin kiểm duyệt sản phẩm
import { z } from 'zod';
import { DATE_RANGE_MESSAGE, dateRangeFields, dateRangeValid, shopQueryField } from '../../../lib/filters';

const filterFields = {
  status: z.enum(['ACTIVE', 'HIDDEN', 'BANNED', 'DELETED']).optional(),
  q: z.string().trim().min(1).max(100).optional(),            // tên sản phẩm
  shop_q: shopQueryField.optional(),                           // tên shop
  category: z.coerce.number().int().positive().optional(),     // id danh mục; chọn danh mục cha thì gồm cả danh mục con
  ...dateRangeFields,                                          // ngày tạo sản phẩm: from / to (yyyy-mm-dd)
};

// GET /admin/products?status=&q=&shop_q=&shop=&category=&from=&to=&page=&limit=
export const adminListProductsQuerySchema = z
  .object({
    ...filterFields,
    shop: z.coerce.number().int().positive().optional(), // id_shop
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine(dateRangeValid, DATE_RANGE_MESSAGE);

// GET /admin/products/by-shop: các shop kèm số sản phẩm theo trạng thái, cùng bộ lọc như trên
export const adminProductsByShopQuerySchema = z
  .object({
    ...filterFields,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .refine(dateRangeValid, DATE_RANGE_MESSAGE);

export const banReasonSchema = z.object({
  reason: z.string().trim().min(5, 'Lý do tối thiểu 5 ký tự').max(500),
});

export type AdminListProductsQuery = z.infer<typeof adminListProductsQuerySchema>;
export type AdminProductsByShopQuery = z.infer<typeof adminProductsByShopQuerySchema>;
