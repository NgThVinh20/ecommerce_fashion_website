// Mã hóa dữ liệu nhạy cảm (số CCCD, ảnh CCCD) bằng AES-256-GCM của thư viện crypto có sẵn trong Node.js.
// - Khóa 32 byte lấy từ biến môi trường CCCD_ENCRYPTION_KEY (64 ký tự hex), không lưu trong CSDL.
// - Mỗi lần mã hóa dùng một IV ngẫu nhiên 12 byte, nên cùng một nội dung mã hóa hai lần cho kết quả khác nhau.
// - GCM sinh thêm thẻ xác thực 16 byte: dữ liệu bị sửa dù chỉ một bit thì giải mã báo lỗi thay vì trả dữ liệu sai.
// - "label" được gắn vào thẻ xác thực (AAD): ảnh mặt trước không thể bị hoán đổi thành ảnh mặt sau hay số CCCD.
// Định dạng dữ liệu mã hóa: IV (12 byte) + thẻ xác thực (16 byte) + dữ liệu mã hóa.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { env } from '../config/env';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

export type CccdLabel = 'cccd-number' | 'cccd-front' | 'cccd-back';

const key = () => Buffer.from(env.CCCD_ENCRYPTION_KEY, 'hex');

export function encryptBuffer(plain: Buffer, label: CccdLabel): Buffer {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key(), iv);
  cipher.setAAD(Buffer.from(label));
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
}

/** Ném lỗi nếu khóa sai, dữ liệu bị sửa, hoặc sai label. */
export function decryptBuffer(blob: Buffer, label: CccdLabel): Buffer {
  if (blob.length < IV_LENGTH + TAG_LENGTH) throw new Error('Dữ liệu mã hóa không hợp lệ');
  const iv = blob.subarray(0, IV_LENGTH);
  const tag = blob.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
  const data = blob.subarray(IV_LENGTH + TAG_LENGTH);
  const decipher = createDecipheriv(ALGORITHM, key(), iv);
  decipher.setAAD(Buffer.from(label));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]);
}

/** Số CCCD: mã hóa thành chuỗi base64 để lưu cột text. */
export const encryptText = (plain: string, label: CccdLabel) => encryptBuffer(Buffer.from(plain, 'utf8'), label).toString('base64');
export const decryptText = (stored: string, label: CccdLabel) => decryptBuffer(Buffer.from(stored, 'base64'), label).toString('utf8');

/** Che số CCCD, chỉ giữ 4 số cuối: ********1234 */
export const maskCccd = (last4: string) => '********' + last4;
