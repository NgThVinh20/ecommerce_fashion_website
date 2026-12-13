// Dữ liệu vào cho voucher: người bán / admin tạo, sửa, lọc; người mua nhập mã khi đặt hàng.
import { z } from 'zod';
import { monthField } from '../../lib/filters';

export const MAX_VOUCHER_DAYS = 180;      // một voucher chạy tối đa 180 ngày
export const MAX_VOUCHER_CODES = 20;      // mỗi đơn: 1 mã sàn + 1 mã mỗi shop
const START_GRACE_MS = 5 * 60_000;        // cho phép thời gian bắt đầu lùi 5 phút (bắt đầu "ngay bây giờ")
const DAY_MS = 24 * 3600_000;

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
};

// Mã voucher: bỏ khoảng trắng hai đầu, đổi in hoa, chỉ chữ không dấu và số
export const voucherCodeField = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{5,20}$/, 'Mã voucher gồm 5–20 chữ cái không dấu hoặc chữ số');

// Mã người mua nhập khi xem trước / đặt hàng: bỏ trùng, sắp xếp (để Idempotency-Key so nội dung ổn định)
export const voucherCodesField = z
  .array(voucherCodeField)
  .max(MAX_VOUCHER_CODES, `Tối đa ${MAX_VOUCHER_CODES} mã mỗi đơn`)
  .default([])
  .transform((codes) => [...new Set(codes)].sort());

// Thời gian dạng ISO 8601 có múi giờ, vd 2026-12-10T00:00:00+07:00
const dateField = z.iso.datetime({ offset: true }).transform((s) => new Date(s));

// Các trường của voucher (không có giá trị mặc định, để khi sửa thì trường không gửi lên được giữ nguyên)
const fields = {
  code: voucherCodeField,
  name: z.string().trim().min(3, 'Tên voucher tối thiểu 3 ký tự').max(100),
  discount_type: z.enum(['FIXED', 'PERCENT']),
  discount_value: z.number().int().positive().max(1_000_000_000),   // FIXED: số tiền; PERCENT: 1–100
  max_discount: z.number().int().positive().max(1_000_000_000).nullable(),
  min_order_value: z.number().int().min(0).max(1_000_000_000),
  usage_limit: z.number().int().min(1).max(1_000_000),
  start_at: dateField,
  end_at: dateField,
};

type Rules = {
  discount_type: 'FIXED' | 'PERCENT';
  discount_value: number;
  max_discount?: number | null;
  start_at: Date;
  end_at: Date;
};

// Quy tắc dùng chung khi tạo và khi sửa voucher chưa bắt đầu
function checkRules(v: Rules, ctx: z.RefinementCtx) {
  const issue = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });

  if (v.discount_type === 'PERCENT') {
    if (v.discount_value > 100) issue('discount_value', 'Giảm theo % chỉ từ 1 đến 100');
    if (v.max_discount == null) issue('max_discount', 'Giảm theo % phải có mức giảm tối đa');
  } else if (v.discount_value < 1000) {
    issue('discount_value', 'Số tiền giảm tối thiểu 1.000đ');
  }

  // Thời gian sai định dạng thì đã có lỗi ở từng trường, bỏ qua phần so sánh
  if (!(v.start_at instanceof Date) || !(v.end_at instanceof Date)) return;
  if (v.start_at.getTime() < Date.now() - START_GRACE_MS) issue('start_at', 'Thời gian bắt đầu không được ở quá khứ');
  if (v.end_at <= v.start_at) {
    issue('end_at', 'Thời gian kết thúc phải sau thời gian bắt đầu');
  } else if (v.end_at.getTime() - v.start_at.getTime() > MAX_VOUCHER_DAYS * DAY_MS) {
    issue('end_at', `Voucher chạy tối đa ${MAX_VOUCHER_DAYS} ngày`);
  }
}

// POST /seller/vouchers, POST /admin/vouchers
export const createVoucherSchema = z
  .object({
    ...fields,
    max_discount: fields.max_discount.optional(),
    min_order_value: fields.min_order_value.default(0),
  })
  .superRefine(checkRules);

// PATCH /:id: gửi trường nào sửa trường đó (đủ quy tắc được kiểm tra lại ở service sau khi gộp với dữ liệu cũ)
export const updateVoucherSchema = z
  .object(fields)
  .partial()
  .refine((d) => Object.keys(d).length > 0, { message: 'Không có trường nào để cập nhật' });

// Kiểm tra lại toàn bộ voucher sau khi gộp dữ liệu cũ với phần sửa (voucher chưa bắt đầu)
export const voucherRulesSchema = z
  .object({ ...fields, start_at: z.date(), end_at: z.date() })
  .superRefine(checkRules);

export const listVouchersQuerySchema = z.object({
  status: z.enum(['upcoming', 'ongoing', 'ended']).optional(), // sắp diễn ra / đang diễn ra / đã kết thúc
  q: z.string().trim().min(1).max(100).optional(),              // tìm theo mã hoặc tên
  discount_type: z.enum(['FIXED', 'PERCENT']).optional(),       // giảm tiền cố định / giảm theo %
  start_month: monthField.optional(),                           // voucher bắt đầu trong tháng yyyy-MM
  end_month: monthField.optional(),                             // voucher kết thúc trong tháng yyyy-MM
  // Gom nhóm: danh sách xếp theo nhóm, meta.groups cho biết số voucher mỗi nhóm (trên toàn bộ kết quả lọc)
  group: z.enum(['discount_type', 'start_month', 'end_month']).optional(),
  ...pagination,
});

export const voucherIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type CreateVoucherInput = z.infer<typeof createVoucherSchema>;
export type UpdateVoucherInput = z.infer<typeof updateVoucherSchema>;
export type ListVouchersQuery = z.infer<typeof listVouchersQuerySchema>;
