// Đơn vị vận chuyển giả lập: sinh mã vận đơn, ký và kiểm chữ ký webhook (HMAC-SHA256).
// Đơn vị vận chuyển báo kết quả giao hàng bằng cách gọi POST /api/v1/shipping/webhook, kèm header X-Signature.
// Khi tích hợp GHN thật: tạo vận đơn bằng API của GHN và kiểm chữ ký theo tài liệu GHN; phần xử lý đơn giữ nguyên.
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env';
import { AppError } from '../middlewares/errorHandler';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const TRACKING_CODE_PATTERN = /^VD[A-Z0-9]{10}$/;
export const WEBHOOK_MAX_AGE_MS = 5 * 60_000; // tin nhắn cũ hơn 5 phút bị từ chối (chống gửi lại tin cũ)

// Mã vận đơn: VD + 10 ký tự ngẫu nhiên, vd VD7K2QXA9MPT
export function generateTrackingCode() {
  let code = 'VD';
  for (let i = 0; i < 10; i++) code += CODE_CHARS[randomInt(CODE_CHARS.length)];
  return code;
}

export type ShippingEvent = {
  tracking_code: string;
  status: 'DELIVERED' | 'FAILED';
  reason?: string;
  timestamp: number; // thời điểm gửi (mili giây)
};

// Chuỗi được ký: các trường nối bằng "|" theo thứ tự cố định
export const signData = (e: ShippingEvent) => [e.tracking_code, e.status, e.reason ?? '', e.timestamp].join('|');

function getSecret() {
  if (!env.SHIPPING_WEBHOOK_SECRET) {
    throw new AppError(503, 'SHIPPING_NOT_CONFIGURED', 'Chưa cấu hình đơn vị vận chuyển (SHIPPING_WEBHOOK_SECRET)');
  }
  return env.SHIPPING_WEBHOOK_SECRET;
}

export function signEvent(e: ShippingEvent) {
  return createHmac('sha256', getSecret()).update(signData(e), 'utf8').digest('hex');
}

// So chữ ký bằng timingSafeEqual (thời gian so không phụ thuộc vào số ký tự đúng)
export function verifyEvent(e: ShippingEvent, signature: string | undefined) {
  if (!signature || !/^[0-9a-f]{64}$/i.test(signature)) return false;
  const expected = Buffer.from(signEvent(e), 'hex');
  const given = Buffer.from(signature, 'hex');
  return given.length === expected.length && timingSafeEqual(given, expected);
}
