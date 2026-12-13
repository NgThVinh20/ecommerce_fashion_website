// Người bán quản lý đơn của shop mình: danh sách, chi tiết, xác nhận, giao cho đơn vị vận chuyển, hủy.
// Chỉ thấy đơn con của shop mình (id_shop lấy từ req.shop, không nhận từ client) và
// không thấy đơn đang chờ thanh toán (người mua chưa trả tiền thì chưa cần chuẩn bị hàng).
import type { Prisma, Shop, SubOrderStatus } from '@prisma/client';
import { prisma } from '../../../lib/prisma';
import { generateTrackingCode } from '../../../lib/shipping';
import { AppError } from '../../../middlewares/errorHandler';
import { cancelSubOrders, itemSelect, pickupInfoSelect, shippingInfoSelect, subOrderTotal, voucherSelect } from '../orders.common';
import { notifySubOrders } from '../order-mail';
import { processApprovedRefunds } from '../../payments/refunds.service';
import { moneyStatus } from '../../wallet/wallet.common';
import type { ListShopOrdersQuery } from '../orders.schema';

const sellerSubOrderSelect = {
  id_sub_order: true, sub_order_code: true, status: true,
  items_total: true, shipping_fee: true, shop_discount: true, platform_discount: true,
  commission_amount: true, seller_amount: true,
  shop_voucher: { select: voucherSelect },
  cancel_reason: true, cancelled_by: true, refund_status: true, refund_reject_reason: true, refunded_at: true,
  created_at: true, confirmed_at: true, shipped_at: true, delivered_at: true, completed_at: true, cancelled_at: true,
  tracking_code: true, returned_at: true, return_reason: true,
  ...shippingInfoSelect, ...pickupInfoSelect,
  // Thông tin giao hàng cần để đóng gói; không lộ email, id tài khoản người mua
  order: {
    select: {
      id_order: true, order_code: true, payment_method: true, payment_status: true,
      receiver_name: true, receiver_phone: true, shipping_address: true, note: true,
    },
  },
  items: { select: itemSelect, orderBy: { id_sub_order_item: 'asc' } },
} satisfies Prisma.SubOrderSelect;

const visible = (shop: Shop): Prisma.SubOrderWhereInput => ({ id_shop: shop.id_shop, status: { not: 'PENDING_PAYMENT' } });
// total: người mua trả cho đơn con; money_status: tiền của người bán (chưa giao / tạm giữ / khả dụng / không có)
const withTotal = <T extends Parameters<typeof subOrderTotal>[0] & { status: SubOrderStatus }>(s: T) =>
  ({ ...s, total: subOrderTotal(s), money_status: moneyStatus(s.status) });

// GET /seller/orders: đơn chờ xác nhận xếp cũ nhất trước (xử lý theo thứ tự đặt), còn lại mới nhất trước
export async function list(shop: Shop, query: ListShopOrdersQuery) {
  const { status, q, page, limit } = query;
  const where: Prisma.SubOrderWhereInput = {
    ...visible(shop),
    ...(status && { status }),
    ...(q && { sub_order_code: { contains: q, mode: 'insensitive' } }),
  };
  const direction = status === 'PENDING' ? 'asc' : 'desc';

  const [rows, total] = await prisma.$transaction([
    prisma.subOrder.findMany({
      where,
      orderBy: [{ created_at: direction }, { id_sub_order: direction }],
      skip: (page - 1) * limit,
      take: limit,
      select: sellerSubOrderSelect,
    }),
    prisma.subOrder.count({ where }),
  ]);
  return { items: rows.map(withTotal), meta: { page, limit, total, total_pages: Math.ceil(total / limit) } };
}

// GET /seller/orders/:id (id đơn con)
export async function getDetail(shop: Shop, id_sub_order: number) {
  const row = await prisma.subOrder.findFirst({
    where: { id_sub_order, ...visible(shop) },
    select: sellerSubOrderSelect,
  });
  if (!row) throw new AppError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');
  return withTotal(row);
}

// PATCH /seller/orders/:id/confirm: chờ xác nhận → đã xác nhận
export async function confirm(shop: Shop, id_sub_order: number) {
  const current = await getDetail(shop, id_sub_order);
  if (current.status !== 'PENDING') {
    throw new AppError(422, 'ORDER_NOT_CONFIRMABLE', 'Chỉ xác nhận được đơn đang chờ xác nhận');
  }
  // Có điều kiện: người mua vừa hủy cùng lúc thì không xác nhận nữa
  const { count } = await prisma.subOrder.updateMany({
    where: { id_sub_order, id_shop: shop.id_shop, status: 'PENDING' },
    data: { status: 'CONFIRMED', confirmed_at: new Date() },
  });
  if (count === 0) throw new AppError(409, 'ORDER_STATUS_CHANGED', 'Trạng thái đơn hàng vừa thay đổi, vui lòng tải lại');
  return getDetail(shop, id_sub_order);
}

// PATCH /seller/orders/:id/ship: đã xác nhận → đang giao. Tạo vận đơn (giả lập: sinh mã vận đơn).
export async function ship(shop: Shop, id_sub_order: number) {
  const current = await getDetail(shop, id_sub_order);
  if (current.status !== 'CONFIRMED') {
    throw new AppError(422, 'ORDER_NOT_SHIPPABLE', 'Chỉ giao được đơn đã xác nhận');
  }
  const { count } = await prisma.subOrder.updateMany({
    where: { id_sub_order, id_shop: shop.id_shop, status: 'CONFIRMED' },
    data: { status: 'SHIPPING', shipped_at: new Date(), tracking_code: generateTrackingCode() },
  });
  if (count === 0) throw new AppError(409, 'ORDER_STATUS_CHANGED', 'Trạng thái đơn hàng vừa thay đổi, vui lòng tải lại');
  notifySubOrders([id_sub_order], 'SHIPPED');
  return getDetail(shop, id_sub_order);
}

const SELLER_CANCELLABLE: SubOrderStatus[] = ['PENDING', 'CONFIRMED'];

// PATCH /seller/orders/:id/cancel: hủy khi chưa giao cho đơn vị vận chuyển, bắt buộc lý do, hoàn tồn kho, hoàn tiền nếu đã trả
export async function cancel(shop: Shop, id_sub_order: number, reason: string) {
  const current = await getDetail(shop, id_sub_order);
  if (!SELLER_CANCELLABLE.includes(current.status)) {
    throw new AppError(422, 'ORDER_NOT_CANCELLABLE', 'Chỉ hủy được đơn đang chờ xác nhận hoặc đã xác nhận');
  }
  await prisma.$transaction((tx) =>
    cancelSubOrders(tx, { ids: [id_sub_order], from: SELLER_CANCELLABLE, by: 'SELLER', reason }));
  // Đơn đã thanh toán: người bán hủy thì tự hoàn tiền cho người mua qua VNPay (không cần admin duyệt)
  await processApprovedRefunds({ id_sub_order });
  notifySubOrders([id_sub_order], 'CANCELLED');
  return getDetail(shop, id_sub_order);
}
