// Kết nối Redis cho BullMQ (hàng đợi việc chạy nền, vd tự hủy đơn quá hạn thanh toán).
// BullMQ tự mở kết nối riêng từ các thông số này, không dùng chung kết nối của lib/redis.ts.
import type { ConnectionOptions } from 'bullmq';
import { env } from '../config/env';

const url = new URL(env.REDIS_URL);

export const queueConnection: ConnectionOptions = {
  host: url.hostname,
  port: Number(url.port || 6379),
  username: url.username || undefined,
  password: url.password ? decodeURIComponent(url.password) : undefined,
  db: url.pathname.length > 1 ? Number(url.pathname.slice(1)) : 0,
  ...(url.protocol === 'rediss:' && { tls: {} }),
  maxRetriesPerRequest: null, // BullMQ yêu cầu cho Worker
};
