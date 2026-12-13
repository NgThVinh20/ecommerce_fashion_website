// Phần lọc dùng chung cho các danh sách của admin: khoảng ngày (theo giờ Việt Nam) và tìm shop theo tên.
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { slugify } from './slug';

const DAY_MS = 86_400_000;

/** Ngày dạng yyyy-mm-dd (lịch Việt Nam) */
export const dateOnlyField = z.iso.date();
export const dateRangeFields = { from: dateOnlyField.optional(), to: dateOnlyField.optional() };

/** Dùng trong .refine() của schema có from / to */
export const dateRangeValid = (v: { from?: string; to?: string }) => !v.from || !v.to || v.from <= v.to;
export const DATE_RANGE_MESSAGE = { message: 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc', path: ['to'] };

const startOfDay = (ymd: string) => new Date(`${ymd}T00:00:00+07:00`);

/** [từ 0h ngày from, hết ngày to]: gte/lt theo giờ Việt Nam; không có from và to thì trả undefined */
export function dateRangeWhere(from?: string, to?: string): Prisma.DateTimeFilter | undefined {
  if (!from && !to) return undefined;
  return {
    ...(from && { gte: startOfDay(from) }),
    ...(to && { lt: new Date(startOfDay(to).getTime() + DAY_MS) }),
  };
}

/** Tháng yyyy-MM: [0h ngày 1, 0h ngày 1 tháng sau) theo giờ Việt Nam */
export const monthField = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Tháng có dạng yyyy-MM');

export function monthRangeWhere(month: string): Prisma.DateTimeFilter {
  const [y, m] = month.split('-').map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  return { gte: startOfDay(`${month}-01`), lt: startOfDay(`${next}-01`) };
}

/** Tháng (yyyy-MM, giờ Việt Nam) của một thời điểm */
export const monthKey = (d: Date) => new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 7);

/** Tìm shop theo tên: không phân biệt hoa thường; gõ không dấu vẫn khớp nhờ so với slug */
export function shopTextWhere(q: string): Prisma.ShopWhereInput {
  const slug = slugify(q);
  return {
    OR: [{ shop_name: { contains: q, mode: 'insensitive' } }, ...(slug ? [{ slug: { contains: slug } }] : [])],
  };
}

export const shopQueryField = z.string().trim().min(1).max(100);
