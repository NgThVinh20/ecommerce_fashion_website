// ---------------- Mã đơn ----------------

import { CancelledBy, Prisma, SubOrderStatus } from "@prisma/client";
import { randomInt } from "crypto";
import { AppError } from "../../middlewares/errorHandler";
import { releaseVouchers } from "../vouchers/vouchers.common";
import { releaseCompleted } from "../wallet/wallet.common";

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; 
// Mã đơn tổng: DH + yyMMdd + 6 ký tự ngẫu nhiên, vd DH261203A7K2QX
export function generateOrderCode(now = new Date()) {
  const date = now.toISOString().slice(2, 10).replace(/-/g, '');
  let random = '';
  for (let i = 0; i < 6; i++) random += CODE_CHARS[randomInt(CODE_CHARS.length)];
  return `DH${date}${random}`;
}

// hủy đơn con
type CancelOptions = {
  ids: number[];             // các đơn con cần hủy
  from: SubOrderStatus[];    // chỉ hủy khi đơn con đang ở một trong các trạng thái này
  by: CancelledBy;
  reason?: string;
};


export async function cancelSubOrders(tx: Prisma.TransactionClient, opts: CancelOptions) {
  await lockParentOrders(tx, opts.ids);
  const {count} = await tx.subOrder.updateMany({
    where: { id_sub_order: { in: opts.ids }, status: { in: opts.from } },
    data: {
      status: 'CANCELLED',
      cancelled_by: opts.by,
      cancel_reason: opts.reason ?? null,
      cancelled_at: new Date(),
    },
  });
  if (count !== opts.ids.length) {
    throw new AppError(409, 'ORDER_STATUS_CHANGED', 'Trạng thái đơn hàng vừa thay đổi, vui lòng tải lại');
  }
  // Đơn đã thanh toán: người mua hủy → chờ admin xét lý do; người bán / hệ thống hủy → tự duyệt hoàn tiền
  await releaseSubOrders(tx, opts.ids, opts.by === 'BUYER' ? 'REQUESTED' : 'APPROVED');
}

/**
 * Giao thất bại: đơn vị vận chuyển báo không giao được, hàng hoàn về shop. SHIPPING → RETURNED.
 * Hoàn kho, trả lượt voucher, đơn đã thanh toán online thì tự duyệt hoàn tiền (người mua không có lỗi).
 * Trả về false nếu đơn không còn ở SHIPPING (đơn vị vận chuyển báo trùng, hoặc đã báo giao thành công).
 */
export async function returnSubOrder(tx: Prisma.TransactionClient, id_sub_order: number, reason: string) {
  await lockParentOrders(tx, [id_sub_order]);
  const { count } = await tx.subOrder.updateMany({
    where: { id_sub_order, status: 'SHIPPING' },
    data: { status: 'RETURNED', return_reason: reason, returned_at: new Date() },
  });
  if (count === 0) return false;
  await releaseSubOrders(tx, [id_sub_order], 'APPROVED');
  return true;
}

// Đơn con kết thúc mà không giao được (hủy, giao thất bại): hoàn kho, đánh dấu hoàn tiền nếu đã thanh toán, trả lượt voucher
async function releaseSubOrders(tx: Prisma.TransactionClient, ids: number[], refundStatus: 'REQUESTED' | 'APPROVED') {
  await restoreStock(tx, ids);
  await markRefundIfPaid(tx, ids, refundStatus);
  // Trả lại lượt voucher (voucher sàn: chỉ khi mọi đơn con của đơn tổng đều đã hủy hoặc hoàn hàng)
  await releaseVouchers(tx, ids);
}

/**
 * Hoàn tất đơn con đã giao: DELIVERED → COMPLETED (người mua bấm "Đã nhận hàng", hoặc hết thời gian chờ).
 * `extra`: điều kiện thêm (đơn của người mua này; đã giao trước mốc thời gian). Trả về false nếu không cập nhật được.
 * Cùng transaction: chuyển tiền của đơn từ tạm giữ sang khả dụng.
 */
export async function completeSubOrder(tx: Prisma.TransactionClient, id_sub_order: number, extra: Prisma.SubOrderWhereInput = {}) {
  const { count } = await tx.subOrder.updateMany({
    where: { ...extra, id_sub_order, status: 'DELIVERED' },
    data: { status: 'COMPLETED', completed_at: new Date() },
  });
  if (count === 0) return false;
  await releaseCompleted(tx, id_sub_order);
  return true;
}

// Khóa dòng đơn tổng trước khi hủy (cùng thứ tự với IPN: đơn tổng → đơn con). Hai lần hủy hai đơn con của cùng
// một đơn chạy lần lượt, nên lần sau thấy đúng là mọi đơn con đã hủy và trả lại voucher sàn.
async function lockParentOrders(tx: Prisma.TransactionClient, subOrderIds: number[]) {
  const parents = await tx.subOrder.findMany({
    where: { id_sub_order: { in: subOrderIds } },
    distinct: ['id_order'],
    orderBy: { id_order: 'asc' },
    select: { id_order: true },
  });
  for (const { id_order } of parents) {
    await tx.order.update({ where: { id_order }, data: { updated_at: new Date() } });
  }
}

// Đơn con đã kết thúc mà không giao được
export const ENDED_STATUSES: SubOrderStatus[] = ['CANCELLED', 'RETURNED'];

// Đơn con đã hủy / hoàn hàng thuộc đơn tổng đã thanh toán → cần hoàn tiền số tiền của đơn con đó
export async function markRefundIfPaid(tx: Prisma.TransactionClient, subOrderIds: number[], status: 'REQUESTED' | 'APPROVED') {
  await tx.subOrder.updateMany({
    where: {
      id_sub_order: { in: subOrderIds },
      status: { in: ENDED_STATUSES },
      refund_status: 'NONE',
      order: { payment_status: 'PAID' },
    },
    data: { refund_status: status },
  });
}

// Cộng lại tồn kho cho các dòng hàng của những đơn con vừa hủy / hoàn hàng
async function restoreStock(tx: Prisma.TransactionClient, subOrderIds: number[]) {
  const rows = await tx.subOrderItem.groupBy({
    by: ['id_sku'],
    where: { id_sub_order: { in: subOrderIds } },
    _sum: { quantity: true },
    orderBy: { id_sku: 'asc' }, // cùng thứ tự với lúc trừ kho để tránh deadlock
  });
  for (const row of rows) {
    await tx.sku.update({
      where: { id_sku: row.id_sku },
      data: { stock: { increment: row._sum.quantity ?? 0 } },
    });
  }
}
// Dòng hàng: bản chụp lúc đặt
export const itemSelect = {
  id_sub_order_item: true, id_sku: true, id_product: true,
  product_name: true, sku_code: true, size: true, color: true, image_url: true,
  unit_price: true, quantity: true, line_total: true,
} satisfies Prisma.SubOrderItemSelect;

// Thông tin vận chuyển chụp lúc đặt (người mua không cần thấy SĐT và địa chỉ lấy hàng)
export const shippingInfoSelect = {
  shipping_method_name: true, est_days_min: true, est_days_max: true,
  parcel_weight_g: true, parcel_chargeable_g: true, parcel_length_cm: true, parcel_width_cm: true, parcel_height_cm: true,
  goods_type: true,
} satisfies Prisma.SubOrderSelect;
export const pickupInfoSelect = { pickup_name: true, pickup_phone: true, pickup_address: true } satisfies Prisma.SubOrderSelect;

export const shopSelect = { id_shop: true, shop_name: true, slug: true } satisfies Prisma.ShopSelect;

// Số tiền người mua trả cho một đơn con (cũng là số tiền hoàn khi hủy đơn con đã thanh toán)
export function subOrderTotal(s: {
  items_total: Prisma.Decimal; shipping_fee: Prisma.Decimal; shop_discount: Prisma.Decimal; platform_discount: Prisma.Decimal;
}) {
  return s.items_total.add(s.shipping_fee).sub(s.shop_discount).sub(s.platform_discount);
}

// Voucher hiển thị kèm đơn
export const voucherSelect = { code: true, name: true } satisfies Prisma.VoucherSelect;