// Admin kiểm duyệt sản phẩm
import { z } from 'zod';

// GET /admin/products?status=&q=&shop=&page=&limit=
export const adminListProductsQuerySchema = z.object({
  status: z.enum(['ACTIVE', 'HIDDEN', 'BANNED', 'DELETED']).optional(),
  q: z.string().trim().min(1).max(100).optional(),
  shop: z.coerce.number().int().positive().optional(), // id_shop
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const banReasonSchema = z.object({
  reason: z.string().trim().min(5, 'Lý do tối thiểu 5 ký tự').max(500),
});

export type AdminListProductsQuery = z.infer<typeof adminListProductsQuerySchema>;
