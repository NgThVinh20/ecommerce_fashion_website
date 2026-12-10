// Tính tiền giảm và dùng / trả lượt voucher. Dùng chung cho đặt hàng (orders.service) và hủy đơn (orders.common).
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../middlewares/errorHandler';

type Db = Prisma.TransactionClient;
type Decimal = Prisma.Decimal;
const ZERO = new Prisma.Decimal(0);
const sum = (values: Decimal[]) => values.reduce((a, b) => a.add(b), ZERO);

// ---------------- Trạng thái theo thời gian ----------------

export type VoucherState = 'UPCOMING' | 'ONGOING' | 'ENDED';

export function voucherState(v: { start_at: Date; end_at: Date }, now = new Date()): VoucherState {
  if (now < v.start_at) return 'UPCOMING';
  if (now >= v.end_at) return 'ENDED';
  return 'ONGOING';
}

// Điều kiện lọc theo trạng thái (sắp diễn ra / đang diễn ra / đã kết thúc)
export function stateWhere(state: VoucherState, now = new Date()): Prisma.VoucherWhereInput {
  if (state === 'UPCOMING') return { start_at: { gt: now } };
  if (state === 'ENDED') return { end_at: { lte: now } };
  return { start_at: { lte: now }, end_at: { gt: now } };
}

// ---------------- Tính tiền giảm ----------------

export const checkoutVoucherSelect = {
  id_voucher: true, scope: true, id_shop: true, code: true, name: true,
  discount_type: true, discount_value: true, max_discount: true, min_order_value: true,
  usage_limit: true, used_count: true, start_at: true, end_at: true,
} satisfies Prisma.VoucherSelect;

export type CheckoutVoucher = Prisma.VoucherGetPayload<{ select: typeof checkoutVoucherSelect }>;

// Thông tin voucher trả về cho người mua (preview, chi tiết đơn)
export const voucherBrief = (v: CheckoutVoucher) => ({ id_voucher: v.id_voucher, code: v.code, name: v.name });

/** Số tiền giảm của một voucher trên số tiền `base`: làm tròn đến đồng, không quá mức tối đa, không quá `base`. */
export function discountOf(v: CheckoutVoucher, base: Decimal) {
  let amount = v.discount_type === 'FIXED'
    ? v.discount_value
    : base.mul(v.discount_value).div(100).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
  if (v.max_discount && amount.gt(v.max_discount)) amount = v.max_discount;
  return Prisma.Decimal.min(amount, base);
}

/**
 * Chia `total` thành các phần theo tỉ lệ `weights` (phương pháp phần dư lớn nhất):
 * mỗi phần làm tròn xuống, số đồng còn thiếu cộng lần lượt cho các phần có phần lẻ lớn nhất.
 * Tổng các phần đúng bằng `total`, và mỗi phần không vượt `weight` của nó (khi total ≤ tổng weights).
 */
export function allocate(total: Decimal, weights: Decimal[]) {
  const totalWeight = sum(weights);
  if (totalWeight.isZero()) return weights.map(() => ZERO);

  const exact = weights.map((w) => total.mul(w).div(totalWeight));
  const parts = exact.map((e) => e.toDecimalPlaces(0, Prisma.Decimal.ROUND_DOWN));
  let rest = total.sub(sum(parts)).toNumber();

  const byFraction = exact
    .map((e, i) => ({ i, fraction: e.sub(parts[i]) }))
    .sort((a, b) => b.fraction.cmp(a.fraction) || a.i - b.i);
  for (let k = 0; rest > 0; k++, rest--) {
    const { i } = byFraction[k];
    parts[i] = parts[i].add(1);
  }
  return parts;
}

function ensureMinOrder(v: CheckoutVoucher, base: Decimal) {
  if (base.lt(v.min_order_value)) {
    throw new AppError(422, 'VOUCHER_MIN_ORDER_NOT_MET',
      `Voucher ${v.code} áp dụng cho đơn từ ${v.min_order_value.toNumber().toLocaleString('vi-VN')}đ`);
  }
}

const notApplicable = (v: CheckoutVoucher) =>
  new AppError(422, 'VOUCHER_NOT_APPLICABLE', `Voucher ${v.code} không áp dụng được cho các sản phẩm đã chọn`);

/**
 * Đọc các voucher người mua nhập và kiểm tra còn dùng được:
 * có tồn tại, đang trong thời gian, còn lượt, người này chưa dùng.
 * (Đây chỉ là kiểm tra để báo lỗi sớm; lúc đặt hàng, claimVouchers kiểm tra lại có điều kiện.)
 */
export async function loadVouchers(db: Db, id_user: number, codes: string[], now = new Date()) {
  if (codes.length === 0) return [];

  const vouchers = await db.voucher.findMany({
    where: { code: { in: codes } },
    orderBy: { id_voucher: 'asc' },
    select: checkoutVoucherSelect,
  });
  const missing = codes.find((code) => !vouchers.some((v) => v.code === code));
  if (missing) throw new AppError(404, 'VOUCHER_NOT_FOUND', `Không tìm thấy voucher ${missing}`);

  for (const v of vouchers) {
    const state = voucherState(v, now);
    if (state === 'UPCOMING') throw new AppError(422, 'VOUCHER_NOT_STARTED', `Voucher ${v.code} chưa đến thời gian sử dụng`);
    if (state === 'ENDED') throw new AppError(422, 'VOUCHER_EXPIRED', `Voucher ${v.code} đã hết hạn`);
    if (v.used_count >= v.usage_limit) throw new AppError(422, 'VOUCHER_USED_UP', `Voucher ${v.code} đã hết lượt sử dụng`);
  }

  const used = await db.voucherUsage.findFirst({
    where: { id_user, id_voucher: { in: vouchers.map((v) => v.id_voucher) } },
    select: { voucher: { select: { code: true } } },
  });
  if (used) throw new AppError(422, 'VOUCHER_ALREADY_USED', `Bạn đã dùng voucher ${used.voucher.code}`);

  return vouchers;
}

type ShopGroup = { shop: { id_shop: number }; items_total: Decimal; commission_amount: Decimal };

/**
 * Áp voucher vào các nhóm hàng theo shop (mỗi nhóm sẽ thành một đơn con):
 * - Voucher shop: mỗi shop tối đa 1 mã, tính trên tiền hàng của shop đó. Hoa hồng tính trên giá trước giảm,
 *   người bán chịu toàn bộ voucher shop, nên giảm không vượt phần người bán nhận (seller_amount ≥ 0).
 * - Voucher sàn: tối đa 1 mã, tính trên tổng tiền hàng sau voucher shop, rồi chia về các đơn con theo tỉ lệ
 *   (để hủy / hoàn tiền một đơn con thì hoàn đúng số người mua đã trả cho đơn con đó). Sàn chịu, người bán nhận đủ.
 * Phí ship không được giảm.
 */
export function applyVouchers<G extends ShopGroup>(groups: G[], vouchers: CheckoutVoucher[]) {
  const platform = vouchers.filter((v) => v.scope === 'PLATFORM');
  if (platform.length > 1) throw new AppError(422, 'DUPLICATE_VOUCHER', 'Mỗi đơn chỉ dùng được 1 voucher sàn');

  const byShop = new Map<number, CheckoutVoucher>();
  for (const v of vouchers) {
    if (v.scope !== 'SHOP' || v.id_shop === null) continue;
    if (byShop.has(v.id_shop)) throw new AppError(422, 'DUPLICATE_VOUCHER', 'Mỗi shop chỉ dùng được 1 voucher');
    if (!groups.some((g) => g.shop.id_shop === v.id_shop)) throw notApplicable(v);
    byShop.set(v.id_shop, v);
  }

  const withShopDiscount = groups.map((g) => {
    const v = byShop.get(g.shop.id_shop);
    let shop_discount = ZERO;
    if (v) {
      ensureMinOrder(v, g.items_total);
      shop_discount = Prisma.Decimal.min(discountOf(v, g.items_total), g.items_total.sub(g.commission_amount));
      if (shop_discount.lte(0)) throw notApplicable(v);
    }
    return { ...g, shop_voucher: v ? voucherBrief(v) : null, shop_discount };
  });

  const pv = platform[0];
  const bases = withShopDiscount.map((g) => g.items_total.sub(g.shop_discount));
  let shares = bases.map(() => ZERO);
  if (pv) {
    const base = sum(bases);
    ensureMinOrder(pv, base);
    const amount = discountOf(pv, base);
    if (amount.lte(0)) throw notApplicable(pv);
    shares = allocate(amount, bases);
  }

  return {
    groups: withShopDiscount.map((g, i) => ({ ...g, platform_discount: shares[i] })),
    platform_voucher: pv ? voucherBrief(pv) : null,
  };
}

// ---------------- Dùng lượt khi đặt hàng ----------------

/**
 * Giữ lượt cho các voucher của đơn (gọi trong transaction đặt hàng), theo id tăng dần để tránh deadlock:
 *   UPDATE vouchers SET used_count = used_count + 1
 *   WHERE id_voucher = ? AND used_count < usage_limit AND start_at <= now AND end_at > now
 * Nhiều người cùng dùng voucher còn 1 lượt: câu lệnh chạy lần lượt trên cùng một dòng, chỉ một người được cập nhật.
 */
export async function claimVouchers(tx: Db, vouchers: { id_voucher: number; code: string }[], now: Date) {
  const sorted = [...vouchers].sort((a, b) => a.id_voucher - b.id_voucher);
  for (const v of sorted) {
    const { count } = await tx.voucher.updateMany({
      where: {
        id_voucher: v.id_voucher,
        used_count: { lt: prisma.voucher.fields.usage_limit },
        start_at: { lte: now },
        end_at: { gt: now },
      },
      data: { used_count: { increment: 1 } },
    });
    if (count === 0) throw new AppError(422, 'VOUCHER_USED_UP', `Voucher ${v.code} vừa hết lượt hoặc đã kết thúc`);
  }
}

/**
 * Ghi người dùng đã dùng voucher trong đơn nào. Unique (id_voucher, id_user): hai tab cùng đặt với một mã
 * thì tab sau vi phạm unique, cả transaction bị hủy (không mất lượt, không tạo đơn).
 */
export async function recordUsages(tx: Db, id_user: number, id_order: number, voucherIds: number[]) {
  if (voucherIds.length === 0) return;
  try {
    await tx.voucherUsage.createMany({ data: voucherIds.map((id_voucher) => ({ id_voucher, id_user, id_order })) });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError(422, 'VOUCHER_ALREADY_USED', 'Bạn đã dùng voucher này rồi');
    }
    throw err;
  }
}

// ---------------- Trả lượt khi hủy đơn ----------------

/**
 * Trả lại lượt voucher cho các đơn con vừa bị hủy hoặc giao thất bại (gọi trong transaction hủy đơn, sau khi đã đổi trạng thái):
 * - Voucher shop: trả khi đơn con dùng nó bị hủy.
 * - Voucher sàn: chỉ trả khi mọi đơn con của đơn tổng đều đã hủy (hoặc giao thất bại, hàng hoàn về shop).
 * Thứ tự khóa: dòng voucher trước, dòng voucher_usages sau (cùng thứ tự với lúc đặt hàng), tránh deadlock.
 */
export async function releaseVouchers(tx: Db, subOrderIds: number[]) {
  const subs = await tx.subOrder.findMany({
    where: { id_sub_order: { in: subOrderIds } },
    select: { id_order: true, id_shop_voucher: true, order: { select: { id_user: true, id_platform_voucher: true } } },
  });

  const releases: { id_voucher: number; id_user: number; id_order: number }[] = [];
  for (const s of subs) {
    if (s.id_shop_voucher) releases.push({ id_voucher: s.id_shop_voucher, id_user: s.order.id_user, id_order: s.id_order });
  }

  const ordersWithPlatform = new Map(
    subs.filter((s) => s.order.id_platform_voucher).map((s) => [s.id_order, s.order] as const),
  );
  for (const [id_order, order] of ordersWithPlatform) {
    const active = await tx.subOrder.count({ where: { id_order, status: { notIn: ['CANCELLED', 'RETURNED'] } } });
    if (active === 0) releases.push({ id_voucher: order.id_platform_voucher!, id_user: order.id_user, id_order });
  }

  releases.sort((a, b) => a.id_voucher - b.id_voucher);
  for (const r of releases) {
    const usage = await tx.voucherUsage.findUnique({
      where: { id_voucher_id_user: { id_voucher: r.id_voucher, id_user: r.id_user } },
      select: { id_voucher_usage: true, id_order: true },
    });
    if (!usage || usage.id_order !== r.id_order) continue; // đã trả trước đó
    await tx.voucher.updateMany({
      where: { id_voucher: r.id_voucher, used_count: { gt: 0 } },
      data: { used_count: { decrement: 1 } },
    });
    await tx.voucherUsage.delete({ where: { id_voucher_usage: usage.id_voucher_usage } });
  }
}
