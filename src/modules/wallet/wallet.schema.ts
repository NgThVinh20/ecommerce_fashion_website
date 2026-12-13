import { z } from 'zod';
import { DATE_RANGE_MESSAGE, dateRangeFields, dateRangeValid } from '../../lib/filters';
import { env } from '../../config/env';

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
};

const withdrawalStatusField = z.enum(['PENDING', 'PAID', 'REJECTED', 'CANCELLED']);

// POST /seller/withdrawals: số tiền nguyên đồng, tối thiểu WITHDRAWAL_MIN_AMOUNT
export const createWithdrawalSchema = z.object({
  amount: z.number().int()
    .min(env.WITHDRAWAL_MIN_AMOUNT, `Số tiền rút tối thiểu ${env.WITHDRAWAL_MIN_AMOUNT.toLocaleString('vi-VN')}đ`)
    .max(1_000_000_000),
});

// GET /seller/wallet/transactions
export const listTransactionsQuerySchema = z
  .object({
    bucket: z.enum(['PENDING', 'AVAILABLE']).optional(),
    type: z.enum(['ORDER_DELIVERED', 'ORDER_COMPLETED', 'WITHDRAWAL', 'WITHDRAWAL_FEE', 'WITHDRAWAL_REVERSAL', 'FEE_REVERSAL']).optional(),
    ...dateRangeFields, // ngày ghi bút toán: from / to (yyyy-mm-dd, giờ Việt Nam)
    ...pagination,
  })
  .refine(dateRangeValid, DATE_RANGE_MESSAGE);

// GET /seller/withdrawals
export const listWithdrawalsQuerySchema = z
  .object({
    status: withdrawalStatusField.optional(),
    ...dateRangeFields, // ngày tạo lệnh rút: from / to (yyyy-mm-dd, giờ Việt Nam)
    ...pagination,
  })
  .refine(dateRangeValid, DATE_RANGE_MESSAGE);

// GET /admin/withdrawals: lọc trạng thái, tìm theo tên shop
export const adminListWithdrawalsQuerySchema = z
  .object({
    status: withdrawalStatusField.optional(),
    q: z.string().trim().min(1).max(100).optional(),
    ...dateRangeFields, // ngày tạo lệnh rút: from / to (yyyy-mm-dd, giờ Việt Nam)
    ...pagination,
  })
  .refine(dateRangeValid, DATE_RANGE_MESSAGE);

// PATCH /admin/withdrawals/:id/paid
export const markPaidSchema = z.object({
  transfer_ref: z.string().trim().min(3, 'Nhập mã giao dịch ngân hàng').max(100),
});

// PATCH /admin/withdrawals/:id/reject
export const rejectWithdrawalSchema = z.object({
  reason: z.string().trim().min(5, 'Lý do tối thiểu 5 ký tự').max(500),
});

export const withdrawalIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type ListTransactionsQuery = z.infer<typeof listTransactionsQuerySchema>;
export type ListWithdrawalsQuery = z.infer<typeof listWithdrawalsQuerySchema>;
export type AdminListWithdrawalsQuery = z.infer<typeof adminListWithdrawalsQuerySchema>;
