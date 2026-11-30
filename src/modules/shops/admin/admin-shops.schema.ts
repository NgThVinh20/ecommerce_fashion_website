import { z } from 'zod';

// ---------------- Admin ----------------

export const shopIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

// GET /admin/shops?status=PENDING&q=vinh&page=1&limit=20
export const listShopsQuerySchema = z.object({
  status: z.enum(['PENDING', 'ACTIVE', 'REJECTED', 'LOCKED']).optional(),
  q: z.string().trim().min(1).max(100).optional(), // tìm theo tên shop hoặc email chủ shop
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// Lý do từ chối / khóa shop
export const reasonSchema = z.object({
  reason: z.string().trim().min(5, 'Lý do tối thiểu 5 ký tự').max(500),
});

export type ListShopsQuery = z.infer<typeof listShopsQuerySchema>;
