// Ví của người bán: số dư, lịch sử bút toán, lệnh rút tiền.
// Shop lấy từ req.shop (requireActiveShop), không nhận id_shop từ client.
import type { Prisma, Shop } from '@prisma/client';
import { env } from '../../../config/env';
import { dateRangeWhere } from '../../../lib/filters';
import { prisma } from '../../../lib/prisma';
import { AppError } from '../../../middlewares/errorHandler';
import { BANK_LOCK_MS, closeWithdrawal, postEntries, vnDayStart, vnMonthStart } from '../wallet.common';
import type { ListTransactionsQuery, ListWithdrawalsQuery } from '../wallet.schema';

type Db = Prisma.TransactionClient;
const COUNTED_STATUSES = ['PENDING', 'PAID'] as const; // lệnh được tính vào hạn mức ngày và số lần rút trong tháng

const maskAccount = (n: string) => '*'.repeat(Math.max(n.length - 4, 0)) + n.slice(-4);

// Đã rút bao nhiêu hôm nay, bao nhiêu lần trong tháng (theo giờ Việt Nam)
async function usage(db: Db, id_shop: number, now: Date) {
  const today = await db.withdrawal.aggregate({
    where: { id_shop, status: { in: [...COUNTED_STATUSES] }, created_at: { gte: vnDayStart(now) } },
    _sum: { amount: true },
  });
  const monthCount = await db.withdrawal.count({
    where: { id_shop, status: { in: [...COUNTED_STATUSES] }, created_at: { gte: vnMonthStart(now) } },
  });
  return { todayAmount: today._sum.amount?.toNumber() ?? 0, monthCount };
}

const feeFor = (monthCount: number) => (monthCount === 0 ? 0 : env.WITHDRAWAL_FEE); // lần đầu trong tháng miễn phí

// GET /seller/wallet
export async function getWallet(shop: Shop) {
  const now = new Date();
  const s = await prisma.shop.findUniqueOrThrow({
    where: { id_shop: shop.id_shop },
    select: { pending_balance: true, available_balance: true, bank_name: true, bank_account_number: true, bank_account_name: true, bank_updated_at: true },
  });
  const { todayAmount, monthCount } = await usage(prisma, shop.id_shop, now);
  const lockedUntil = s.bank_updated_at && s.bank_updated_at.getTime() + BANK_LOCK_MS > now.getTime()
    ? new Date(s.bank_updated_at.getTime() + BANK_LOCK_MS) : null;
  const pendingWithdrawals = await prisma.withdrawal.count({ where: { id_shop: shop.id_shop, status: 'PENDING' } });

  return {
    pending_balance: s.pending_balance,      // tạm giữ: đơn đã giao, chưa hoàn tất
    available_balance: s.available_balance,  // khả dụng: rút được
    withdrawal: {
      min_amount: env.WITHDRAWAL_MIN_AMOUNT,
      daily_limit: env.WITHDRAWAL_DAILY_LIMIT,
      withdrawn_today: todayAmount,
      remaining_today: Math.max(0, env.WITHDRAWAL_DAILY_LIMIT - todayAmount),
      next_fee: feeFor(monthCount),
      locked_until: lockedUntil,             // vừa đổi tài khoản ngân hàng
      pending_count: pendingWithdrawals,
    },
    bank: s.bank_account_number
      ? { bank_name: s.bank_name, bank_account_number: maskAccount(s.bank_account_number), bank_account_name: s.bank_account_name }
      : null,
  };
}

// GET /seller/wallet/transactions: lịch sử bút toán, mới nhất trước
export async function listTransactions(shop: Shop, query: ListTransactionsQuery) {
  const { bucket, type, from, to, page, limit } = query;
  const created_at = dateRangeWhere(from, to);
  const where: Prisma.LedgerEntryWhereInput = {
    id_shop: shop.id_shop, ...(bucket && { bucket }), ...(type && { type }), ...(created_at && { created_at }),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.ledgerEntry.findMany({
      where,
      orderBy: { id_ledger_entry: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id_ledger_entry: true, type: true, bucket: true, amount: true, balance_after: true, created_at: true,
        sub_order: { select: { id_sub_order: true, sub_order_code: true } },
        id_withdrawal: true,
      },
    }),
    prisma.ledgerEntry.count({ where }),
  ]);
  return { items: rows, meta: { page, limit, total, total_pages: Math.ceil(total / limit) } };
}

const withdrawalSelect = {
  id_withdrawal: true, amount: true, fee: true, status: true,
  bank_name: true, bank_account_number: true, bank_account_name: true,
  transfer_ref: true, reject_reason: true, processed_at: true, created_at: true,
} satisfies Prisma.WithdrawalSelect;

const maskWithdrawal = <T extends { bank_account_number: string }>(w: T) => ({ ...w, bank_account_number: maskAccount(w.bank_account_number) });

/**
 * POST /seller/withdrawals: gửi lệnh rút. Một transaction:
 * 1. Khóa dòng shop (UPDATE): mọi lệnh rút, bút toán của shop chạy lần lượt, nên phép cộng số đã rút hôm nay luôn đúng
 *    dù người bán gửi nhiều lệnh cùng lúc.
 * 2. Kiểm tra: có tài khoản ngân hàng, không vừa đổi ngân hàng trong 24 giờ, đủ khả dụng (tiền rút + phí), không vượt hạn mức ngày.
 * 3. Tạo lệnh (chụp tài khoản ngân hàng), trừ khả dụng: bút toán rút tiền và bút toán phí.
 */
export async function createWithdrawal(shop: Shop, amount: number) {
  const now = new Date();
  const id_withdrawal = await prisma.$transaction(async (tx) => {
    const s = await tx.shop.update({
      where: { id_shop: shop.id_shop },
      data: { updated_at: now },
      select: { available_balance: true, bank_name: true, bank_account_number: true, bank_account_name: true, bank_updated_at: true },
    });
    if (!s.bank_name || !s.bank_account_number || !s.bank_account_name) {
      throw new AppError(422, 'BANK_ACCOUNT_MISSING', 'Shop chưa có tài khoản ngân hàng nhận tiền');
    }
    if (s.bank_updated_at && now.getTime() - s.bank_updated_at.getTime() < BANK_LOCK_MS) {
      const until = new Date(s.bank_updated_at.getTime() + BANK_LOCK_MS);
      throw new AppError(422, 'BANK_RECENTLY_CHANGED', `Vừa đổi tài khoản ngân hàng, rút tiền mở lại lúc ${until.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}`);
    }

    const { todayAmount, monthCount } = await usage(tx, shop.id_shop, now);
    const fee = feeFor(monthCount);
    if (s.available_balance.lt(amount + fee)) {
      throw new AppError(422, 'INSUFFICIENT_BALANCE',
        `Số dư khả dụng không đủ (cần ${(amount + fee).toLocaleString('vi-VN')}đ gồm phí ${fee.toLocaleString('vi-VN')}đ)`);
    }
    if (todayAmount + amount > env.WITHDRAWAL_DAILY_LIMIT) {
      const remaining = Math.max(0, env.WITHDRAWAL_DAILY_LIMIT - todayAmount);
      throw new AppError(422, 'DAILY_LIMIT_EXCEEDED', `Vượt hạn mức rút trong ngày, hôm nay còn rút được ${remaining.toLocaleString('vi-VN')}đ`);
    }

    const w = await tx.withdrawal.create({
      data: {
        id_shop: shop.id_shop, amount, fee,
        bank_name: s.bank_name, bank_account_number: s.bank_account_number, bank_account_name: s.bank_account_name,
      },
      select: { id_withdrawal: true, amount: true, fee: true },
    });
    await postEntries(tx, shop.id_shop, [
      { type: 'WITHDRAWAL', bucket: 'AVAILABLE', amount: w.amount.neg(), id_withdrawal: w.id_withdrawal },
      { type: 'WITHDRAWAL_FEE', bucket: 'AVAILABLE', amount: w.fee.neg(), id_withdrawal: w.id_withdrawal },
    ]);
    return w.id_withdrawal;
  });
  return getWithdrawal(shop, id_withdrawal);
}

// GET /seller/withdrawals
export async function listWithdrawals(shop: Shop, query: ListWithdrawalsQuery) {
  const { status, from, to, page, limit } = query;
  const created_at = dateRangeWhere(from, to);
  const where: Prisma.WithdrawalWhereInput = { id_shop: shop.id_shop, ...(status && { status }), ...(created_at && { created_at }) };
  const [rows, total] = await prisma.$transaction([
    prisma.withdrawal.findMany({ where, orderBy: { id_withdrawal: 'desc' }, skip: (page - 1) * limit, take: limit, select: withdrawalSelect }),
    prisma.withdrawal.count({ where }),
  ]);
  return { items: rows.map(maskWithdrawal), meta: { page, limit, total, total_pages: Math.ceil(total / limit) } };
}

// GET /seller/withdrawals/:id
export async function getWithdrawal(shop: Shop, id_withdrawal: number) {
  const w = await prisma.withdrawal.findFirst({ where: { id_withdrawal, id_shop: shop.id_shop }, select: withdrawalSelect });
  if (!w) throw new AppError(404, 'WITHDRAWAL_NOT_FOUND', 'Không tìm thấy lệnh rút tiền');
  return maskWithdrawal(w);
}

// PATCH /seller/withdrawals/:id/cancel: hủy lệnh đang chờ, trả lại khả dụng cả tiền rút và phí
export async function cancelWithdrawal(shop: Shop, id_withdrawal: number) {
  const current = await getWithdrawal(shop, id_withdrawal);
  if (current.status !== 'PENDING') {
    throw new AppError(422, 'WITHDRAWAL_NOT_PENDING', 'Chỉ hủy được lệnh rút đang chờ chuyển khoản');
  }
  const done = await prisma.$transaction((tx) =>
    closeWithdrawal(tx, id_withdrawal, { id_shop: shop.id_shop }, { status: 'CANCELLED' }));
  if (!done) throw new AppError(409, 'WITHDRAWAL_STATUS_CHANGED', 'Lệnh rút vừa được xử lý, vui lòng tải lại');
  return getWithdrawal(shop, id_withdrawal);
}
