import { AppError } from "../middlewares/errorHandler";
import { createHash } from 'node:crypto';
import type { Request } from 'express';
import { redis } from './redis';




const TTL_SECONDS  = 24 * 60 * 60; // 24 hours in seconds
const KEY_PATTERN = /^[A-Za-z0-9_-]{8,100}$/;
type Entry<T> = { status: 'PROCESSING'; hash: string } | { status: 'DONE'; hash: string; result: T }; // trạng thái của 1 req 

//đọc header idempotency-key từ request
export function readIdempotencyKey(req: Request): string {
  const key = req.get('Idempotency-Key');
  if (!key) throw new AppError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Thiếu header Idempotency-Key');
  if (!KEY_PATTERN.test(key)) {
    throw new AppError(400, 'INVALID_IDEMPOTENCY_KEY', 'Idempotency-Key gồm 8–100 ký tự chữ, số, - hoặc _');
  }
  return key;
}
/**
 * Chạy handler đúng một lần cho mỗi key.
 * - Lần đầu: giữ chỗ bằng SET NX (chỉ một request giữ được), chạy handler, lưu kết quả.
 * - Lần sau cùng key, cùng nội dung: trả lại kết quả cũ (replayed = true), không chạy lại.
 * - Lần trước còn đang chạy: 409. Cùng key nhưng nội dung khác: 422.
 * - Handler lỗi: xóa key để client sửa lại rồi gửi lại được.
 */
export async function runIdempotent<T>(
  scope: string,
  key: string,
  payload: unknown,
  handler: () => Promise<T>,
): Promise<{ replayed: boolean; result: T }> {
  const redisKey = `idem:${scope}:${key}`;
  const hash = createHash('sha256').update(JSON.stringify(payload)).digest('hex');

  const reserved = await redis.set(redisKey, JSON.stringify({ status: 'PROCESSING', hash }), 'EX', TTL_SECONDS, 'NX');
  // key đã tồn tại 
  if (!reserved) {
    const raw = await redis.get(redisKey);
    if (!raw) return runIdempotent(scope, key, payload, handler); // key vừa hết hạn giữa hai lệnh: giữ chỗ lại

    const entry = JSON.parse(raw) as Entry<T>;
    if (entry.hash !== hash) {
      throw new AppError(422, 'IDEMPOTENCY_KEY_REUSED', 'Idempotency-Key đã dùng cho một yêu cầu khác');
    }
    if (entry.status === 'DONE') return { replayed: true, result: entry.result };
    throw new AppError(409, 'REQUEST_IN_PROGRESS', 'Yêu cầu này đang được xử lý, vui lòng đợi');
  }

  try {
    const result = await handler();
    await redis.set(redisKey, JSON.stringify({ status: 'DONE', hash, result }), 'EX', TTL_SECONDS);
    return { replayed: false, result };
  } catch (err) {
    await redis.del(redisKey);
    throw err;
  }
}