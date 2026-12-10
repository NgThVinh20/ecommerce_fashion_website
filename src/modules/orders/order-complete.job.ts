// Tự hoàn tất đơn con đã giao sau AUTO_COMPLETE_DAYS ngày (mặc định 3) nếu người mua không bấm "Đã nhận hàng".
// - Giao thành công: thêm một việc hẹn giờ (delayed job) chạy đúng lúc hết thời gian chờ.
// - Đến giờ: worker hoàn tất đơn nếu vẫn đang DELIVERED và đã giao đủ lâu.
// - Server khởi động: quét một lượt các đơn đã quá thời gian chờ (phòng khi Redis mất việc hẹn giờ).
// Hoàn tất bằng cập nhật có điều kiện nên chạy nhiều lần, hoặc trùng lúc người mua bấm, vẫn chỉ hoàn tất một lần.
import { Queue, Worker } from 'bullmq';
import { env } from '../../config/env';
import { prisma } from '../../lib/prisma';
import { queueConnection } from '../../lib/queue';
import { completeSubOrder } from './orders.common';

const QUEUE_NAME = 'order-complete';
const SAFETY_MS = 5_000; // chạy trễ hơn mốc 5 giây để chắc chắn đã đủ thời gian chờ
type CompleteJob = { id_sub_order: number };

let queue: Queue<CompleteJob> | undefined;
const getQueue = () => (queue ??= new Queue<CompleteJob>(QUEUE_NAME, { connection: queueConnection }));

const waitMs = () => env.AUTO_COMPLETE_DAYS * 24 * 3600_000;

// Hẹn giờ tự hoàn tất một đơn con. jobId theo id đơn con: thêm trùng cũng chỉ có một việc.
export async function scheduleAutoComplete(id_sub_order: number, deliveredAt: Date) {
  await getQueue().add('complete', { id_sub_order }, {
    jobId: `complete-${id_sub_order}`,
    delay: Math.max(0, deliveredAt.getTime() + waitMs() - Date.now()) + SAFETY_MS,
    attempts: 3,
    backoff: { type: 'exponential', delay: 5_000 },
    removeOnComplete: true,
    removeOnFail: 100,
  });
}

// Hoàn tất một đơn con nếu vẫn đang chờ và đã giao đủ lâu. Trả về true nếu đã hoàn tất.
export async function autoCompleteSubOrder(id_sub_order: number) {
  const deliveredBefore = new Date(Date.now() - waitMs());
  return prisma.$transaction((tx) => completeSubOrder(tx, id_sub_order, { delivered_at: { lte: deliveredBefore } }));
}

// Quét các đơn đã giao quá thời gian chờ mà chưa hoàn tất (chạy khi server khởi động)
export async function completeOverdueSubOrders() {
  const overdue = await prisma.subOrder.findMany({
    where: { status: 'DELIVERED', delivered_at: { lte: new Date(Date.now() - waitMs()) } },
    select: { id_sub_order: true },
    take: 500,
  });
  let completed = 0;
  for (const { id_sub_order } of overdue) {
    try {
      if (await autoCompleteSubOrder(id_sub_order)) completed++;
    } catch (err) {
      console.error(`Tự hoàn tất đơn con ${id_sub_order} lỗi:`, (err as Error).message);
    }
  }
  return completed;
}

// Gọi một lần trong server.ts
export function startOrderCompleteWorker() {
  const worker = new Worker<CompleteJob>(
    QUEUE_NAME,
    async (job) => { await autoCompleteSubOrder(job.data.id_sub_order); },
    { connection: queueConnection, concurrency: 5 },
  );
  worker.on('failed', (job, err) => console.error(`Tự hoàn tất đơn con ${job?.data.id_sub_order} lỗi:`, err.message));
  worker.on('error', (err) => console.error('Lỗi hàng đợi tự hoàn tất đơn:', err.message));

  completeOverdueSubOrders()
    .then((n) => { if (n > 0) console.log(`Đã tự hoàn tất ${n} đơn quá thời gian chờ`); })
    .catch((err) => console.error('Quét đơn chờ hoàn tất lỗi:', err.message));

  return worker;
}
