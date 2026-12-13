// Tham số của API thống kê (biểu đồ trang tổng quan của người bán và admin)
import { z } from 'zod';

export const statsQuerySchema = z.object({
  days: z.coerce.number().int().refine((d) => [7, 14, 30, 60, 90].includes(d), { message: 'days chỉ nhận 7, 14, 30, 60 hoặc 90' }).default(30),
  group: z.enum(['day', 'week']).default('day'), // gom theo ngày hoặc theo tuần (tuần bắt đầu từ thứ Hai)
});

export type StatsQuery = z.infer<typeof statsQuerySchema>;
