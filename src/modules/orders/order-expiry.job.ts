// Tự hủy đơn VNPAY quá hạn thanh toán (mặc định 15 phút), dùng hàng đợi BullMQ trên Redis.
// - Đặt hàng VNPAY xong: thêm một việc hẹn giờ (delayed job) chạy đúng lúc hết hạn.
// - Đến giờ: worker hủy đơn nếu vẫn chưa thanh toán, hoàn tồn kho.
// - Server khởi động: quét một lượt các đơn đã quá hạn (phòng khi Redis mất việc hẹn giờ).
// Hủy bằng cập nhật có điều kiện nên chạy nhiều lần vẫn chỉ hủy một lần, và không hủy nhầm đơn vừa thanh toán.
import { Queue, Worker } from 'bullmq';
import { prisma } from '../../lib/prisma';
import { queueConnection } from '../../lib/queue';
import { notifySubOrders } from './order-mail';
import { cancelSubOrders } from './orders.common';

const QUEUE_NAME = 'order-expiry';
type ExpiryJob = { id_order: number };

let queue: Queue<ExpiryJob> | undefined;
const getQueue = () => (queue ??= new Queue<ExpiryJob>(QUEUE_NAME, { connection: queueConnection }));

// Hẹn giờ hủy một đơn. jobId theo mã đơn: thêm trùng cũng chỉ có một việc.
export async function scheduleOrderExpiry(id_order: number, expiresAt: Date) {
  await getQueue().add('expire', { id_order }, {
    jobId: `order-${id_order}`,
    delay: Math.max(0, expiresAt.getTime() - Date.now()),
    attempts: 3,
    backoff: { type: 'exponential', delay: 5_000 },
    removeOnComplete: true,
    removeOnFail: 100,
  });
}

// Hủy một đơn nếu vẫn chưa thanh toán và đã quá hạn. Trả về true nếu đã hủy.
export async function cancelExpiredOrder(id_order: number) {
  let cancelledIds: number[] = [];
  const done = await prisma.$transaction(async (tx) => {
    // Khóa dòng đơn tổng và kiểm tra trong cùng một câu lệnh: IPN báo tiền về đúng lúc này thì một bên chờ bên kia
    // (IPN xong trước → đơn đã PAID, không hủy; hủy xong trước → IPN thấy đơn con đã hủy, tự hoàn tiền).
    const now = new Date();
    const { count } = await tx.order.updateMany({
      where: { id_order, payment_status: 'UNPAID', payment_expires_at: { lte: now } },
      data: { updated_at: now },
    });
    if (count === 0) return false; // đã thanh toán, hoặc chưa đến hạn

    const subs = await tx.subOrder.findMany({
      where: { id_order, status: 'PENDING_PAYMENT' },
      select: { id_sub_order: true },
    });
    if (subs.length === 0) return false; // đã hủy trước đó

    cancelledIds = subs.map((s) => s.id_sub_order);
    await cancelSubOrders(tx, {
      ids: cancelledIds,
      from: ['PENDING_PAYMENT'],
      by: 'SYSTEM',
      reason: 'Quá thời hạn thanh toán',
    });
    return true;
  });
  if (done) notifySubOrders(cancelledIds, 'CANCELLED');
  return done;
}

// Quét các đơn đã quá hạn mà chưa bị hủy (chạy khi server khởi động)
export async function cancelOverdueOrders() {
  const overdue = await prisma.order.findMany({
    where: {
      payment_status: 'UNPAID',
      payment_expires_at: { lte: new Date() },
      sub_orders: { some: { status: 'PENDING_PAYMENT' } },
    },
    select: { id_order: true },
    take: 500,
  });
  let cancelled = 0;
  for (const { id_order } of overdue) {
    try {
      if (await cancelExpiredOrder(id_order)) cancelled++;
    } catch (err) {
      console.error(`Tự hủy đơn ${id_order} lỗi:`, (err as Error).message);
    }
  }
  return cancelled;
}

// Gọi một lần trong server.ts
export function startOrderExpiryWorker() {
  const worker = new Worker<ExpiryJob>(
    QUEUE_NAME,
    async (job) => { await cancelExpiredOrder(job.data.id_order); },
    { connection: queueConnection, concurrency: 5 },
  );
  worker.on('failed', (job, err) => console.error(`Tự hủy đơn ${job?.data.id_order} lỗi:`, err.message));
  worker.on('error', (err) => console.error('Lỗi hàng đợi tự hủy đơn:', err.message));

  cancelOverdueOrders()
    .then((n) => { if (n > 0) console.log(`Đã tự hủy ${n} đơn quá hạn thanh toán`); })
    .catch((err) => console.error('Quét đơn quá hạn lỗi:', err.message));

  return worker;
}
