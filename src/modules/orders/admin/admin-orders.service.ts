// Admin xem đơn toàn sàn: danh sách đơn con (lọc trạng thái, tìm theo mã đơn / email người mua), chi tiết đơn tổng.
import type { Prisma } from '@prisma/client';
import { prisma } from '../../../lib/prisma';
import { dateRangeWhere, shopTextWhere } from '../../../lib/filters';
import { AppError } from '../../../middlewares/errorHandler';
import { itemSelect, shopSelect, subOrderTotal, voucherSelect } from '../orders.common';
import type { ListAllOrdersQuery } from '../orders.schema';

const buyerSelect = { id_user: true, fullname: true, email: true } satisfies Prisma.UserSelect;
const withTotal = <T extends Parameters<typeof subOrderTotal>[0]>(s: T) => ({ ...s, total: subOrderTotal(s) });

// GET /admin/orders
export async function list(query: ListAllOrdersQuery) {
  const { status, refund_status, q, shop, shop_q, payment_method, from, to, page, limit } = query;
  const created_at = dateRangeWhere(from, to);
  const where: Prisma.SubOrderWhereInput = {
    ...(status && { status }),
    ...(refund_status && { refund_status }),
    ...(shop && { id_shop: shop }),
    ...(shop_q && { shop: shopTextWhere(shop_q) }),
    ...(payment_method && { order: { payment_method } }),
    ...(created_at && { created_at }),
    ...(q && {
      OR: [
        { sub_order_code: { contains: q, mode: 'insensitive' } },
        { order: { user: { email: { contains: q, mode: 'insensitive' } } } },
      ],
    }),
  };

  const [rows, total] = await prisma.$transaction([
    prisma.subOrder.findMany({
      where,
      orderBy: [{ created_at: 'desc' }, { id_sub_order: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id_sub_order: true, sub_order_code: true, status: true,
        items_total: true, shipping_fee: true, shop_discount: true, platform_discount: true,
        commission_amount: true, seller_amount: true,
        cancel_reason: true, cancelled_by: true, refund_status: true, tracking_code: true, created_at: true,
        shop: { select: shopSelect },
        order: { select: { id_order: true, order_code: true, payment_method: true, payment_status: true, user: { select: buyerSelect } } },
      },
    }),
    prisma.subOrder.count({ where }),
  ]);
  return { items: rows.map(withTotal), meta: { page, limit, total, total_pages: Math.ceil(total / limit) } };
}

// GET /admin/orders/:id (id đơn tổng): đầy đủ người mua, các đơn con, hoa hồng
export async function getDetail(id_order: number) {
  const order = await prisma.order.findUnique({
    where: { id_order },
    include: {
      user: { select: buyerSelect },
      platform_voucher: { select: voucherSelect },
      sub_orders: {
        orderBy: { id_sub_order: 'asc' },
        include: {
          shop: { select: shopSelect },
          shop_voucher: { select: voucherSelect },
          items: { select: { ...itemSelect, commission_rate: true, commission_amount: true }, orderBy: { id_sub_order_item: 'asc' } },
          refunds: { orderBy: { id_refund: 'desc' } }, // nhật ký các lần gọi API hoàn tiền
        },
      },
      payments: { orderBy: { id_payment: 'asc' }, omit: { raw_ipn: true } },
    },
  });
  if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');
  return { ...order, sub_orders: order.sub_orders.map(withTotal) };
}
