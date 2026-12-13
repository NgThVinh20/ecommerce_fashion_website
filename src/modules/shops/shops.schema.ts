import { z } from 'zod';
import { PROVINCES } from '../../lib/provinces';

// GET /shops/:slug (trang shop công khai)
export const slugParamSchema = z.object({
  slug: z.string().min(1).max(120),
});

// GET /shops?q=&province=&page=&limit= : tìm shop đang hoạt động theo tên (gõ không dấu vẫn khớp), lọc theo tỉnh/thành
export const searchShopsQuerySchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  province: z.enum(PROVINCES, { message: 'Tỉnh/thành không hợp lệ' }).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export type SearchShopsQuery = z.infer<typeof searchShopsQuerySchema>;
