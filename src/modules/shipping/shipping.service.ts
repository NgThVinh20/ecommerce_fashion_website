// Nhận kết quả giao hàng từ đơn vị vận chuyển (webhook).
// - DELIVERED: SHIPPING → DELIVERED, cộng lượt bán, cộng tiền tạm giữ cho người bán, hẹn giờ tự hoàn tất.
// - FAILED: SHIPPING → RETURNED (hàng hoàn về shop): hoàn kho, trả voucher, đơn đã trả online thì tự hoàn tiền.
// Đơn vị vận chuyển có thể gửi trùng hoặc gửi lại: mọi bước là cập nhật có điều kiện nên chỉ xử lý một lần.
import { prisma } from '../../lib/prisma';
import { type ShippingEvent, verifyEvent, WEBHOOK_MAX_AGE_MS } from '../../lib/shipping';
import { AppError } from '../../middlewares/errorHandler';
import { notifySubOrders } from '../orders/order-mail';
import { returnSubOrder } from '../orders/orders.common';
import { scheduleAutoComplete } from '../orders/order-complete.job';
import { processApprovedRefunds } from '../payments/refunds.service';
import { creditDelivered } from '../wallet/wallet.common';

export async function handleWebhook(event: ShippingEvent, signature: string | undefined) {
  if (!verifyEvent(event, signature)) throw new AppError(401, 'INVALID_SIGNATURE', 'Sai chữ ký');
  if (Math.abs(Date.now() - event.timestamp) > WEBHOOK_MAX_AGE_MS) {
    throw new AppError(400, 'WEBHOOK_EXPIRED', 'Tin nhắn đã quá hạn (lệch quá 5 phút)');
  }

  const sub = await prisma.subOrder.findUnique({
    where: { tracking_code: event.tracking_code },
    select: { id_sub_order: true },
  });
  if (!sub) throw new AppError(404, 'SHIPMENT_NOT_FOUND', 'Không tìm thấy vận đơn');

  const applied = event.status === 'DELIVERED'
    ? await markDelivered(sub.id_sub_order)
    : await markReturned(sub.id_sub_order, event.reason!);

  const { status } = await prisma.subOrder.findUniqueOrThrow({ where: { id_sub_order: sub.id_sub_order }, select: { status: true } });
  return { applied, status }; // applied = false: tin trùng, hoặc đơn không còn đang giao
}

// Giao thành công. Lượt bán cộng ở đây (không cộng lúc đặt), theo id_product tăng dần để tránh deadlock.
async function markDelivered(id_sub_order: number) {
  const deliveredAt = new Date();
  const applied = await prisma.$transaction(async (tx) => {
    const { count } = await tx.subOrder.updateMany({
      where: { id_sub_order, status: 'SHIPPING' },
      data: { status: 'DELIVERED', delivered_at: deliveredAt },
    });
    if (count === 0) return false;

    const sold = await tx.subOrderItem.groupBy({
      by: ['id_product'],
      where: { id_sub_order },
      _sum: { quantity: true },
      orderBy: { id_product: 'asc' },
    });
    for (const row of sold) {
      await tx.product.update({
        where: { id_product: row.id_product },
        data: { sold_count: { increment: row._sum.quantity ?? 0 } },
      });
    }
    // Tiền tạm giữ ghi khi giao thành công, cho cả COD và đơn đã trả online
    await creditDelivered(tx, id_sub_order);
    return true;
  });

  if (applied) {
    notifySubOrders([id_sub_order], 'DELIVERED');
    // Lỗi Redis không làm hỏng việc giao hàng: server khởi động lại sẽ quét đơn quá thời gian chờ
    await scheduleAutoComplete(id_sub_order, deliveredAt).catch((err) =>
      console.error(`Hẹn giờ tự hoàn tất đơn con ${id_sub_order} lỗi:`, err.message));
  }
  return applied;
}

// Giao thất bại. Hoàn tiền gọi VNPay sau khi commit, không chờ (trả lời đơn vị vận chuyển ngay).
async function markReturned(id_sub_order: number, reason: string) {
  const applied = await prisma.$transaction((tx) => returnSubOrder(tx, id_sub_order, reason));
  if (applied) {
    notifySubOrders([id_sub_order], 'RETURNED');
    processApprovedRefunds({ id_sub_order }).catch((err) =>
      console.error(`Hoàn tiền đơn con ${id_sub_order} lỗi:`, err.message));
  }
  return applied;
}
