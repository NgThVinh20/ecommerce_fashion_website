// ---------------- Mã đơn ----------------

import { CancelledBy, Prisma, SubOrderStatus } from "@prisma/client";
import { randomInt } from "crypto";
import { AppError } from "../../middlewares/errorHandler";
import { releaseVouchers } from "../vouchers/vouchers.common";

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
  await restoreStock(tx, opts.ids);
  // Đơn đã thanh toán: người mua hủy → chờ admin xét lý do; người bán / hệ thống hủy → tự duyệt hoàn tiền
  await markRefundIfPaid(tx, opts.ids, opts.by === 'BUYER' ? 'REQUESTED' : 'APPROVED');
  // Trả lại lượt voucher (voucher sàn: chỉ khi mọi đơn con của đơn tổng đều đã hủy)
  await releaseVouchers(tx, opts.ids);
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

// Đơn con đã hủy thuộc đơn tổng đã thanh toán → cần hoàn tiền số tiền của đơn con đó
export async function markRefundIfPaid(tx: Prisma.TransactionClient, subOrderIds: number[], status: 'REQUESTED' | 'APPROVED') {
  await tx.subOrder.updateMany({
    where: {
      id_sub_order: { in: subOrderIds },
      status: 'CANCELLED',
      refund_status: 'NONE',
      order: { payment_status: 'PAID' },
    },
    data: { refund_status: status },
  });
}

// Cộng lại tồn kho cho các dòng hàng của những đơn con vừa hủy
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

export const shopSelect = { id_shop: true, shop_name: true, slug: true } satisfies Prisma.ShopSelect;

// Số tiền người mua trả cho một đơn con (cũng là số tiền hoàn khi hủy đơn con đã thanh toán)
export function subOrderTotal(s: {
  items_total: Prisma.Decimal; shipping_fee: Prisma.Decimal; shop_discount: Prisma.Decimal; platform_discount: Prisma.Decimal;
}) {
  return s.items_total.add(s.shipping_fee).sub(s.shop_discount).sub(s.platform_discount);
}

// Voucher hiển thị kèm đơn
export const voucherSelect = { code: true, name: true } satisfies Prisma.VoucherSelect;