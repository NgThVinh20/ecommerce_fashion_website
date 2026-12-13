// Giấy tờ định danh của chủ shop (CCCD): số CCCD và ảnh hai mặt, tất cả đều lưu dạng đã mã hóa (AES-256-GCM).
// Người bán chỉ thấy số đã che (********1234). Chỉ admin xem được số và ảnh đã giải mã khi duyệt hồ sơ.
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { decryptBuffer, decryptText, encryptBuffer, encryptText, maskCccd } from '../../lib/cccd-crypto';
import { deletePrivate, getPrivate, putPrivate } from '../../lib/private-storage';
import { AppError } from '../../middlewares/errorHandler';

export const cccdNumberSchema = z.string().trim().regex(/^\d{12}$/, 'Số CCCD gồm 12 chữ số');

export type IdentitySide = 'front' | 'back';
export const identitySideSchema = z.enum(['front', 'back']);

const FOLDER = 'shop-identity';

// Nhận dạng ảnh theo nội dung file (không tin vào đuôi file hay Content-Type do client gửi)
function detectImageMime(buf: Buffer): string | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

export interface StoredIdentityImage { public_id: string; mime: string }

/** Kiểm tra là ảnh thật, mã hóa rồi lưu riêng tư. */
export async function storeImage(file: Express.Multer.File, side: IdentitySide): Promise<StoredIdentityImage> {
  const mime = detectImageMime(file.buffer);
  if (!mime) throw new AppError(400, 'INVALID_FILE_TYPE', 'Ảnh CCCD phải là ảnh JPEG, PNG hoặc WebP hợp lệ');
  const encrypted = encryptBuffer(file.buffer, side === 'front' ? 'cccd-front' : 'cccd-back');
  return { public_id: await putPrivate(encrypted, FOLDER), mime };
}

/** Lưu cả hai mặt cùng lúc; một mặt lỗi thì xóa mặt đã lưu. */
export async function storeBothImages(front: Express.Multer.File, back: Express.Multer.File) {
  const results = await Promise.allSettled([storeImage(front, 'front'), storeImage(back, 'back')]);
  const ok = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value.public_id] : []));
  const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
  if (failed) {
    await deletePrivate(ok);
    throw failed.reason;
  }
  return { front: (results[0] as PromiseFulfilledResult<StoredIdentityImage>).value, back: (results[1] as PromiseFulfilledResult<StoredIdentityImage>).value };
}

export const encryptNumber = (cccd: string) => ({ cccd_number_enc: encryptText(cccd, 'cccd-number'), cccd_last4: cccd.slice(-4) });

/** Tóm tắt cho người bán / trang admin: chỉ số đã che, không có số đầy đủ hay đường dẫn ảnh. */
export async function getSummary(id_shop: number) {
  const row = await prisma.shopIdentity.findUnique({
    where: { id_shop },
    select: { cccd_last4: true, updated_at: true },
  });
  return row ? { submitted: true, cccd_masked: maskCccd(row.cccd_last4), updated_at: row.updated_at } : { submitted: false, cccd_masked: null, updated_at: null };
}

async function findIdentity(id_shop: number) {
  const row = await prisma.shopIdentity.findUnique({ where: { id_shop } });
  if (!row) throw new AppError(404, 'IDENTITY_NOT_FOUND', 'Gian hàng chưa cung cấp CCCD');
  return row;
}

function decryptFailed(err: unknown): never {
  console.error('Không giải mã được dữ liệu CCCD (sai CCCD_ENCRYPTION_KEY hoặc dữ liệu bị sửa):', err);
  throw new AppError(500, 'IDENTITY_DECRYPT_FAILED', 'Không giải mã được dữ liệu CCCD');
}

/** Admin: số CCCD đầy đủ. */
export async function getNumberForAdmin(id_shop: number, id_admin: number) {
  const row = await findIdentity(id_shop);
  let cccd_number: string;
  try {
    cccd_number = decryptText(row.cccd_number_enc, 'cccd-number');
  } catch (err) {
    decryptFailed(err);
  }
  console.info(`[cccd] admin ${id_admin} xem hồ sơ CCCD của shop ${id_shop}`);
  return { cccd_number, updated_at: row.updated_at };
}

/** Admin: ảnh đã giải mã (trả buffer + loại ảnh để gửi thẳng cho trình duyệt, không lưu bộ nhớ đệm). */
export async function getImageForAdmin(id_shop: number, side: IdentitySide, id_admin: number) {
  const row = await findIdentity(id_shop);
  const public_id = side === 'front' ? row.front_public_id : row.back_public_id;
  const mime = side === 'front' ? row.front_mime : row.back_mime;
  try {
    const encrypted = await getPrivate(public_id);
    const image = decryptBuffer(encrypted, side === 'front' ? 'cccd-front' : 'cccd-back');
    console.info(`[cccd] admin ${id_admin} xem ảnh ${side} CCCD của shop ${id_shop}`);
    return { image, mime };
  } catch (err) {
    decryptFailed(err);
  }
}
