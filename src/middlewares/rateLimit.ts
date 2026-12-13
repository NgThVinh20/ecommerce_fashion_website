/**
 * Giới hạn số request (rate limit) bằng Redis, kiểu "cửa sổ cố định":
 * mỗi người (hoặc mỗi IP) có một bộ đếm cho mỗi cửa sổ thời gian; vượt quá thì trả 429.
 *
 * Dùng Lua để tăng bộ đếm và đặt thời hạn trong MỘT bước nguyên tử:
 * nếu làm 2 lệnh INCR rồi EXPIRE riêng, server sập giữa chừng sẽ để lại bộ đếm không bao giờ hết hạn.
 */
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { redis } from '../lib/redis';
import { AppError } from './errorHandler';

const INCREMENT_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
local ttl = redis.call('PTTL', KEYS[1])
if count == 1 or ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return { count, ttl }
`;

type Options = {
  name: string;                         // tên nhóm giới hạn, nằm trong khóa Redis: rl:<name>:<ai>
  windowSeconds: number;                // độ dài cửa sổ
  max: number;                          // số request tối đa trong một cửa sổ
  by: 'user-or-ip' | 'ip';              // đếm theo người dùng (nếu đã biết) hay luôn theo IP
  skip?: (req: Request) => boolean;     // trả true thì không đếm request này
};

export function rateLimit(options: Options) {
  const windowMs = options.windowSeconds * 1000;

  return async function limit(req: Request, res: Response, next: NextFunction) {
    if (!env.RATE_LIMIT_ENABLED || options.skip?.(req)) return next();

    const who = options.by === 'user-or-ip' && req.user ? `user:${req.user.sub}` : `ip:${req.ip}`;
    const key = `rl:${options.name}:${who}`;

    let count: number;
    let ttlMs: number;
    try {
      [count, ttlMs] = (await redis.eval(INCREMENT_SCRIPT, 1, key, String(windowMs))) as [number, number];
    } catch (err) {
      // Redis lỗi thì không chặn người dùng (ưu tiên hệ thống vẫn chạy), chỉ ghi log
      console.error('Rate limit: không đọc được Redis:', (err as Error).message);
      return next();
    }

    const resetSeconds = Math.max(1, Math.ceil(ttlMs / 1000));
    res.setHeader('RateLimit-Limit', String(options.max));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, options.max - count)));
    res.setHeader('RateLimit-Reset', String(resetSeconds));

    if (count > options.max) {
      res.setHeader('Retry-After', String(resetSeconds));
      throw new AppError(429, 'TOO_MANY_REQUESTS', `Bạn gửi quá nhiều yêu cầu, vui lòng thử lại sau ${resetSeconds} giây`);
    }
    next();
  };
}

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Không đếm vào giới hạn chung:
// - máy chủ bên ngoài gọi vào (VNPay, đơn vị vận chuyển): đã được bảo vệ bằng chữ ký
// - /auth/refresh: giao diện gọi mỗi lần tải trang, không kèm token nên sẽ dồn hết vào bộ đếm theo IP
const NOT_COUNTED = ['/payments/vnpay/', '/shipping/webhook', '/auth/refresh', '/auth/logout'];

/** Mọi API ghi dữ liệu (POST / PUT / PATCH / DELETE). Đặt SAU optionalAuth để biết người dùng. */
export const writeLimiter = rateLimit({
  name: 'write',
  windowSeconds: 60,
  max: env.RATE_LIMIT_WRITE_PER_MINUTE,
  by: 'user-or-ip',
  skip: (req) => !WRITE_METHODS.has(req.method) || NOT_COUNTED.some((p) => req.path.startsWith(p)),
});

/** Đăng ký, đăng nhập, gửi / nhập OTP, quên mật khẩu: chặt hơn, theo IP (chống đoán mật khẩu, spam email). */
export const authLimiter = rateLimit({
  name: 'auth',
  windowSeconds: 15 * 60,
  max: env.RATE_LIMIT_AUTH_PER_15_MIN,
  by: 'ip',
});
