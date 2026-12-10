import { z } from 'zod';
import { TRACKING_CODE_PATTERN } from '../../lib/shipping';

// POST /shipping/webhook: đơn vị vận chuyển báo kết quả giao hàng.
// Không trim chuỗi: dữ liệu phải giữ nguyên đúng như lúc đơn vị vận chuyển ký.
export const shippingWebhookSchema = z
  .object({
    tracking_code: z.string().regex(TRACKING_CODE_PATTERN, 'Mã vận đơn không hợp lệ'),
    status: z.enum(['DELIVERED', 'FAILED']),
    reason: z.string().min(3).max(500).optional(), // giao thất bại: bắt buộc
    timestamp: z.number().int().positive(),        // thời điểm gửi (mili giây)
  })
  .refine((e) => e.status !== 'FAILED' || e.reason, { path: ['reason'], message: 'Giao thất bại phải có lý do' });
