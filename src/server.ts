
import { env } from './config/env';
import { app } from './app';
import { prisma } from './lib/prisma';
import { startOrderExpiryWorker } from './modules/orders/order-expiry.job';
import { startOrderCompleteWorker } from './modules/orders/order-complete.job';

const server = app.listen(env.PORT, () => {
  console.log(`Server đang chạy tại http://localhost:${env.PORT}`);
});

// Việc chạy nền: tự hủy đơn VNPAY quá hạn thanh toán; tự hoàn tất đơn đã giao quá thời gian chờ
startOrderExpiryWorker();
startOrderCompleteWorker();
