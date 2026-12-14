// Lưu file riêng tư (ảnh CCCD đã mã hóa). Khác với ảnh sản phẩm: không có link công khai.
// - Cloudinary: tải lên với type "authenticated" và resource_type "raw" (file nhị phân đã mã hóa, không xem được như ảnh).
//   Đọc lại bằng link có chữ ký do backend tự ký; link chỉ backend dùng, không bao giờ gửi cho trình duyệt.
// - Khi đặt PRIVATE_STORAGE_DIR (dùng lúc phát triển / kiểm thử không có mạng): lưu file vào thư mục đó trên máy.
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';
import { env } from '../config/env';
import './cloudinary'; // nạp cấu hình Cloudinary

// Tên file không có đuôi: Cloudinary từ chối một số đuôi (ví dụ .bin). Vẫn nhận public_id cũ có đuôi .bin.
const SAFE_ID = /^[\w\-/]+(\.bin)?$/;

function localPath(publicId: string) {
  if (!SAFE_ID.test(publicId) || publicId.includes('..')) throw new Error('public_id không hợp lệ');
  return path.join(env.PRIVATE_STORAGE_DIR!, publicId);
}

/** Lưu nội dung đã mã hóa, trả về public_id để lưu trong CSDL. */
export async function putPrivate(content: Buffer, folder: string): Promise<string> {
  const public_id = `${folder}/${randomUUID()}`;
  if (env.PRIVATE_STORAGE_DIR) {
    const file = localPath(public_id);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
    return public_id;
  }
  const result = await new Promise<UploadApiResponse>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { public_id, resource_type: 'raw', type: 'authenticated', overwrite: false },
      (err, res) => (err || !res ? reject(err ?? new Error('Không tải được file lên Cloudinary')) : resolve(res)),
    );
    stream.end(content);
  });
  return result.public_id;
}

export async function getPrivate(publicId: string): Promise<Buffer> {
  if (env.PRIVATE_STORAGE_DIR) return readFile(localPath(publicId));
  const url = cloudinary.url(publicId, { resource_type: 'raw', type: 'authenticated', sign_url: true, secure: true });
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Cloudinary trả về ${res.status} khi đọc file riêng tư`);
  return Buffer.from(await res.arrayBuffer());
}

/** Xóa file; lỗi chỉ ghi log (dùng để dọn dẹp, không làm hỏng luồng chính). */
export async function deletePrivate(publicIds: string[]) {
  await Promise.all(
    publicIds.map(async (id) => {
      try {
        if (env.PRIVATE_STORAGE_DIR) await rm(localPath(id), { force: true });
        else await cloudinary.uploader.destroy(id, { resource_type: 'raw', type: 'authenticated' });
      } catch (err) {
        console.error(`Không xóa được file riêng tư ${id}:`, err);
      }
    }),
  );
}
