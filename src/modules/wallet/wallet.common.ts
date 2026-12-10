// Sổ cái (ledger) của ví người bán. Mọi thay đổi số dư đều đi qua postEntries trong một transaction:
// cập nhật số dư trên bảng shops rồi ghi bút toán kèm số dư sau bút toán.
// Câu UPDATE khóa dòng shop, nên các bút toán của cùng một shop luôn chạy lần lượt và balance_after luôn đúng.
import type { LedgerBucket, LedgerType, Prisma, SubOrderStatus } from '@prisma/client';

type Db = Prisma.TransactionClient;

export type Entry = {
  type: LedgerType;
  bucket: LedgerBucket;
  amount: Prisma.Decimal; // dương: cộng, âm: trừ
  id_sub_order?: number;
  id_withdrawal?: number;
};

export async function postEntries(tx: Db, id_shop: number, entries: Entry[]) {
  for (const e of entries) {
    if (e.amount.isZero()) continue; // CHECK: bút toán phải khác 0
    const shop = await tx.shop.update({
      where: { id_shop },
      data: e.bucket === 'PENDING'
        ? { pending_balance: { increment: e.amount } }
        : { available_balance: { increment: e.amount } },
      select: { pending_balance: true, available_balance: true },
    });
    await tx.ledgerEntry.create({
      data: {
        id_shop,
        type: e.type,
        bucket: e.bucket,
        amount: e.amount,
        balance_after: e.bucket === 'PENDING' ? shop.pending_balance : shop.available_balance,
        id_sub_order: e.id_sub_order,
        id_withdrawal: e.id_withdrawal,
      },
    });
  }
}

async function subOrderMoney(tx: Db, id_sub_order: number) {
  return tx.subOrder.findUniqueOrThrow({ where: { id_sub_order }, select: { id_shop: true, seller_amount: true } });
}

// Giao thành công (COD và online như nhau): cộng tạm giữ số tiền người bán nhận của đơn con
export async function creditDelivered(tx: Db, id_sub_order: number) {
  const sub = await subOrderMoney(tx, id_sub_order);
  await postEntries(tx, sub.id_shop, [
    { type: 'ORDER_DELIVERED', bucket: 'PENDING', amount: sub.seller_amount, id_sub_order },
  ]);
}

// Hoàn tất: chuyển số tiền đó từ tạm giữ sang khả dụng (hai bút toán)
export async function releaseCompleted(tx: Db, id_sub_order: number) {
  // Đơn đã giao từ trước khi có sổ cái (chưa có bút toán tạm giữ): ghi bù trước để tạm giữ không bị âm
  const credited = await tx.ledgerEntry.findFirst({
    where: { id_sub_order, type: 'ORDER_DELIVERED', bucket: 'PENDING' },
    select: { id_ledger_entry: true },
  });
  if (!credited) await creditDelivered(tx, id_sub_order);

  const sub = await subOrderMoney(tx, id_sub_order);
  await postEntries(tx, sub.id_shop, [
    { type: 'ORDER_COMPLETED', bucket: 'PENDING', amount: sub.seller_amount.neg(), id_sub_order },
    { type: 'ORDER_COMPLETED', bucket: 'AVAILABLE', amount: sub.seller_amount, id_sub_order },
  ]);
}

// Trạng thái tiền của một đơn con (người bán xem doanh thu theo đơn)
export type MoneyStatus = 'NOT_YET' | 'PENDING' | 'AVAILABLE' | 'NONE';
export function moneyStatus(status: SubOrderStatus): MoneyStatus {
  if (status === 'DELIVERED') return 'PENDING';     // tạm giữ
  if (status === 'COMPLETED') return 'AVAILABLE';   // đã vào khả dụng
  if (status === 'CANCELLED' || status === 'RETURNED') return 'NONE';
  return 'NOT_YET';                                 // chưa giao thành công
}

// ---------------- Thời gian theo giờ Việt Nam (UTC+7) ----------------

const VN_OFFSET_MS = 7 * 3600_000;
const DAY_MS = 24 * 3600_000;

// 00:00 hôm nay theo giờ Việt Nam
export function vnDayStart(now = new Date()) {
  const local = now.getTime() + VN_OFFSET_MS;
  return new Date(local - (local % DAY_MS) - VN_OFFSET_MS);
}

// 00:00 ngày 1 của tháng này theo giờ Việt Nam
export function vnMonthStart(now = new Date()) {
  const local = new Date(now.getTime() + VN_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - VN_OFFSET_MS);
}

// ---------------- Lệnh rút tiền ----------------

export const BANK_LOCK_MS = 24 * 3600_000; // khóa rút tiền 24 giờ sau khi đổi tài khoản ngân hàng

/**
 * Kết thúc một lệnh rút đang chờ mà không chuyển tiền (admin từ chối, người bán hủy):
 * cập nhật có điều kiện PENDING → trạng thái mới, rồi trả lại khả dụng cả tiền rút lẫn phí.
 * Trả về false nếu lệnh không còn ở PENDING (vừa được xử lý ở nơi khác).
 */
export async function closeWithdrawal(
  tx: Db,
  id_withdrawal: number,
  where: Prisma.WithdrawalWhereInput,
  data: Prisma.WithdrawalUpdateManyMutationInput & { status: 'REJECTED' | 'CANCELLED' },
) {
  const { count } = await tx.withdrawal.updateMany({
    where: { ...where, id_withdrawal, status: 'PENDING' },
    data: { ...data, processed_at: new Date() },
  });
  if (count === 0) return false;
  const w = await tx.withdrawal.findUniqueOrThrow({ where: { id_withdrawal }, select: { id_shop: true, amount: true, fee: true } });
  await postEntries(tx, w.id_shop, [
    { type: 'WITHDRAWAL_REVERSAL', bucket: 'AVAILABLE', amount: w.amount, id_withdrawal },
    { type: 'FEE_REVERSAL', bucket: 'AVAILABLE', amount: w.fee, id_withdrawal },
  ]);
  return true;
}
