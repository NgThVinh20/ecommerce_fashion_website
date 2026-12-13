// Admin xử lý lệnh rút tiền: chuyển khoản thủ công bên ngoài hệ thống rồi đánh dấu đã chuyển, hoặc từ chối.
import type { Prisma } from '@prisma/client';
import { sendNotice } from '../../../lib/mailer';
import { dateRangeWhere } from '../../../lib/filters';
import { prisma } from '../../../lib/prisma';
import { AppError } from '../../../middlewares/errorHandler';
import { closeWithdrawal } from '../wallet.common';
import type { AdminListWithdrawalsQuery } from '../wallet.schema';

const adminWithdrawalSelect = {
  id_withdrawal: true, amount: true, fee: true, status: true,
  bank_name: true, bank_account_number: true, bank_account_name: true,
  transfer_ref: true, reject_reason: true, processed_by: true, processed_at: true, created_at: true,
  shop: { select: { id_shop: true, shop_name: true, slug: true } },
} satisfies Prisma.WithdrawalSelect;

// GET /admin/withdrawals: lệnh chờ chuyển khoản xếp cũ nhất trước (xử lý theo thứ tự), còn lại mới nhất trước
export async function list(query: AdminListWithdrawalsQuery) {
  const { status, q, from, to, page, limit } = query;
  const created_at = dateRangeWhere(from, to);
  const where: Prisma.WithdrawalWhereInput = {
    ...(status && { status }),
    ...(created_at && { created_at }),
    ...(q && { shop: { shop_name: { contains: q, mode: 'insensitive' } } }),
  };
  const direction = status === 'PENDING' ? 'asc' : 'desc';
  const [rows, total] = await prisma.$transaction([
    prisma.withdrawal.findMany({ where, orderBy: { id_withdrawal: direction }, skip: (page - 1) * limit, take: limit, select: adminWithdrawalSelect }),
    prisma.withdrawal.count({ where }),
  ]);
  return { items: rows, meta: { page, limit, total, total_pages: Math.ceil(total / limit) } };
}

// GET /admin/withdrawals/:id: kèm số tài khoản đầy đủ để chuyển khoản và các bút toán liên quan
export async function getDetail(id_withdrawal: number) {
  const w = await prisma.withdrawal.findUnique({
    where: { id_withdrawal },
    select: {
      ...adminWithdrawalSelect,
      entries: { orderBy: { id_ledger_entry: 'asc' }, select: { type: true, bucket: true, amount: true, balance_after: true, created_at: true } },
    },
  });
  if (!w) throw new AppError(404, 'WITHDRAWAL_NOT_FOUND', 'Không tìm thấy lệnh rút tiền');
  return w;
}

async function ensurePending(id_withdrawal: number) {
  const w = await getDetail(id_withdrawal);
  if (w.status !== 'PENDING') throw new AppError(422, 'WITHDRAWAL_NOT_PENDING', 'Lệnh rút không còn ở trạng thái chờ chuyển khoản');
  return w;
}

const owner = (id_shop: number) =>
  prisma.shop.findUniqueOrThrow({ where: { id_shop }, select: { user: { select: { email: true, fullname: true } } } });

const changed = () => new AppError(409, 'WITHDRAWAL_STATUS_CHANGED', 'Lệnh rút vừa được xử lý, vui lòng tải lại');

// PATCH /admin/withdrawals/:id/paid: đã chuyển khoản (tiền đã trừ khỏi khả dụng lúc gửi lệnh, không ghi thêm bút toán)
export async function markPaid(id_withdrawal: number, id_admin: number, transfer_ref: string) {
  const w = await ensurePending(id_withdrawal);
  const { count } = await prisma.withdrawal.updateMany({
    where: { id_withdrawal, status: 'PENDING' },
    data: { status: 'PAID', transfer_ref, processed_by: id_admin, processed_at: new Date() },
  });
  if (count === 0) throw changed();

  sendNotice((await owner(w.shop.id_shop)).user, 'Lệnh rút tiền đã được chuyển khoản', [
    `Lệnh rút ${w.amount.toNumber().toLocaleString('vi-VN')}đ của shop "${w.shop.shop_name}" đã được chuyển vào tài khoản ${w.bank_name}.`,
    `Mã giao dịch: ${transfer_ref}`,
  ]);
  return getDetail(id_withdrawal);
}

// PATCH /admin/withdrawals/:id/reject: từ chối, trả lại khả dụng cả tiền rút và phí
export async function reject(id_withdrawal: number, id_admin: number, reason: string) {
  const w = await ensurePending(id_withdrawal);
  const done = await prisma.$transaction((tx) =>
    closeWithdrawal(tx, id_withdrawal, {}, { status: 'REJECTED', reject_reason: reason, processed_by: id_admin }));
  if (!done) throw changed();

  sendNotice((await owner(w.shop.id_shop)).user, 'Lệnh rút tiền bị từ chối', [
    `Lệnh rút ${w.amount.toNumber().toLocaleString('vi-VN')}đ của shop "${w.shop.shop_name}" bị từ chối.`,
    `Lý do: ${reason}`,
    'Số tiền (kèm phí nếu có) đã được trả lại số dư khả dụng.',
  ]);
  return getDetail(id_withdrawal);
}
