// Email thông báo cho người mua về đơn hàng: đặt hàng, đang giao, đã giao, giao thất bại, hủy.
// Luôn gọi SAU khi transaction đã commit. Gửi lỗi hoặc đọc dữ liệu lỗi thì chỉ ghi log,
// không làm hỏng thao tác chính (sendNotice cũng chỉ ghi log khi gửi lỗi).
import { prisma } from '../../lib/prisma';
import { sendNotice } from '../../lib/mailer';

export type OrderMailEvent = 'SHIPPED' | 'DELIVERED' | 'RETURNED' | 'CANCELLED';

const money = (n: { toNumber(): number } | number) =>
  `${(typeof n === 'number' ? n : n.toNumber()).toLocaleString('vi-VN')}đ`;
const dateVN = (d: Date) => d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });
const timeVN = (d: Date) => d.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

const itemsSelect = { select: { product_name: true, size: true, color: true, quantity: true }, orderBy: { id_sub_order_item: 'asc' as const } };
const describe = (i: { product_name: string; size: string | null; color: string | null; quantity: number }) =>
  `- ${i.product_name}${[i.size, i.color].filter(Boolean).length ? ` (${[i.size, i.color].filter(Boolean).join(', ')})` : ''} x ${i.quantity}`;

/** Đặt hàng thành công: một email cho cả đơn tổng, liệt kê hàng theo từng shop. */
export async function notifyOrderPlaced(id_order: number) {
  try {
    const order = await prisma.order.findUnique({
      where: { id_order },
      select: {
        order_code: true, payment_method: true, payment_expires_at: true, grand_total: true,
        receiver_name: true, receiver_phone: true, shipping_address: true,
        user: { select: { email: true, fullname: true } },
        sub_orders: {
          orderBy: { id_sub_order: 'asc' },
          select: { sub_order_code: true, shipping_method_name: true, shop: { select: { shop_name: true } }, items: itemsSelect },
        },
      },
    });
    if (!order) return;
    const lines = [
      `Cảm ơn bạn đã đặt hàng. Mã đơn: ${order.order_code}.`,
      ...order.sub_orders.map((s) =>
        `Shop ${s.shop.shop_name} (đơn ${s.sub_order_code}${s.shipping_method_name ? `, ${s.shipping_method_name}` : ''}): ` +
        s.items.map((i) => describe(i).slice(2)).join('; ')),
      `Tổng thanh toán: ${money(order.grand_total)}.`,
      `Giao tới: ${order.receiver_name}, ${order.receiver_phone}, ${order.shipping_address}.`,
      order.payment_method === 'COD'
        ? 'Bạn thanh toán bằng tiền mặt khi nhận hàng. Mỗi shop sẽ xác nhận và giao đơn riêng của mình.'
        : `Vui lòng thanh toán qua VNPay${order.payment_expires_at ? ` trước ${timeVN(order.payment_expires_at)}` : ''}, quá hạn đơn sẽ tự hủy.`,
    ];
    sendNotice(order.user, `Đặt hàng thành công - ${order.order_code}`, lines);
  } catch (err) {
    console.error(`Gửi email đặt hàng ${id_order} lỗi:`, (err as Error).message);
  }
}

/** Đơn con đổi trạng thái: gom theo đơn tổng, mỗi đơn tổng một email. */
export async function notifySubOrders(ids: number[], event: OrderMailEvent) {
  try {
    if (ids.length === 0) return;
    const subs = await prisma.subOrder.findMany({
      where: { id_sub_order: { in: ids } },
      orderBy: { id_sub_order: 'asc' },
      select: {
        id_order: true, sub_order_code: true, tracking_code: true, shipped_at: true,
        est_days_min: true, est_days_max: true, shipping_method_name: true,
        cancelled_by: true, cancel_reason: true, refund_status: true, return_reason: true,
        shop: { select: { shop_name: true } },
        order: { select: { order_code: true, payment_method: true, payment_status: true, user: { select: { email: true, fullname: true } } } },
        items: itemsSelect,
      },
    });
    const byOrder = new Map<number, typeof subs>();
    for (const s of subs) byOrder.set(s.id_order, [...(byOrder.get(s.id_order) ?? []), s]);

    for (const group of byOrder.values()) {
      const { user, order_code, payment_method } = group[0].order;
      const codes = group.map((s) => s.sub_order_code).join(', ');
      const goods = group.flatMap((s) => [`Shop ${s.shop.shop_name} (${s.sub_order_code}):`, ...s.items.map(describe)]);
      const refund = group.some((s) => s.refund_status === 'REQUESTED') ? 'REQUESTED'
        : group.some((s) => s.refund_status === 'APPROVED') ? 'APPROVED' : 'NONE';

      if (event === 'SHIPPED') {
        const s = group[0];
        const eta = s.shipped_at && s.est_days_min != null && s.est_days_max != null
          ? `${dateVN(addDays(s.shipped_at, s.est_days_min))} - ${dateVN(addDays(s.shipped_at, s.est_days_max))}` : null;
        sendNotice(user, `Đơn ${s.sub_order_code} đang được giao`, [
          `Shop ${s.shop.shop_name} đã giao đơn ${s.sub_order_code} (thuộc đơn ${order_code}) cho đơn vị vận chuyển.`,
          ...(s.tracking_code ? [`Mã vận đơn: ${s.tracking_code}${s.shipping_method_name ? ` (${s.shipping_method_name})` : ''}.`] : []),
          ...(eta ? [`Dự kiến giao: ${eta}.`] : []),
          ...goods,
          ...(payment_method === 'COD' ? ['Vui lòng chuẩn bị tiền mặt khi nhận hàng.'] : []),
        ]);
      } else if (event === 'DELIVERED') {
        sendNotice(user, `Đơn ${codes} đã giao thành công`, [
          `Đơn ${codes} (thuộc đơn ${order_code}) đã được giao thành công.`,
          ...goods,
          'Vui lòng kiểm tra hàng và bấm "Đã nhận hàng" trong mục đơn mua. Nếu bạn không thao tác, hệ thống sẽ tự hoàn tất đơn sau thời gian chờ.',
        ]);
      } else if (event === 'RETURNED') {
        sendNotice(user, `Đơn ${codes} giao không thành công`, [
          `Đơn vị vận chuyển không giao được đơn ${codes} (thuộc đơn ${order_code}), hàng được hoàn về shop.`,
          ...(group[0].return_reason ? [`Lý do: ${group[0].return_reason}`] : []),
          ...(refund === 'APPROVED' ? ['Đơn đã thanh toán trực tuyến nên số tiền sẽ được hoàn lại qua VNPay.'] : []),
        ]);
      } else {
        const by = group[0].cancelled_by;
        const reason = group[0].cancel_reason;
        const head = by === 'SELLER'
          ? `Shop ${group[0].shop.shop_name} đã hủy đơn ${codes} (thuộc đơn ${order_code}).`
          : by === 'BUYER' ? `Bạn đã hủy đơn ${codes} (thuộc đơn ${order_code}).`
          : `Đơn ${codes} (thuộc đơn ${order_code}) đã bị hệ thống tự hủy.`;
        sendNotice(user, `Đơn ${codes} đã bị hủy`, [
          head,
          ...(reason ? [`Lý do: ${reason}`] : []),
          ...goods,
          ...(refund === 'APPROVED' ? ['Đơn đã thanh toán nên số tiền sẽ được hoàn lại qua VNPay.']
            : refund === 'REQUESTED' ? ['Yêu cầu hoàn tiền của bạn đang chờ quản trị viên xét duyệt, kết quả sẽ được thông báo sau.'] : []),
        ]);
      }
    }
  } catch (err) {
    console.error(`Gửi email đơn hàng (${event}) lỗi:`, (err as Error).message);
  }
}
