/**
 * Đổi khóa mã hóa CCCD (CCCD_ENCRYPTION_KEY) cho dữ liệu đã lưu.
 *
 * Cách dùng:
 *   1. Trong .env: chép khóa hiện tại sang CCCD_ENCRYPTION_KEY_OLD, rồi đặt khóa mới vào CCCD_ENCRYPTION_KEY.
 *   2. Chạy thử (không ghi gì):   yarn tsx prisma/rotate-cccd-key.ts --dry-run
 *   3. Chạy thật:                yarn tsx prisma/rotate-cccd-key.ts
 *   4. Chạy xong, xóa dòng CCCD_ENCRYPTION_KEY_OLD khỏi .env.
 *
 * Với mỗi hồ sơ: giải mã số CCCD và ảnh hai mặt bằng khóa cũ, mã hóa lại bằng khóa mới, tải ảnh mới lên,
 * cập nhật CSDL, rồi mới xóa ảnh cũ. Hồ sơ đã ở khóa mới thì bỏ qua, nên chạy lại nhiều lần vẫn an toàn.
 * Script không in số CCCD hay nội dung ảnh ra màn hình.
 */
import { createDecipheriv } from 'node:crypto';
import { env } from '../src/config/env';
import { prisma } from '../src/lib/prisma';
import { encryptBuffer, encryptText, type CccdLabel } from '../src/lib/cccd-crypto';
import { deletePrivate, getPrivate, putPrivate } from '../src/lib/private-storage';

const FOLDER = 'shop-identity';
const DRY_RUN = process.argv.includes('--dry-run');

const oldHex = process.env.CCCD_ENCRYPTION_KEY_OLD ?? '';
if (!/^[0-9a-fA-F]{64}$/.test(oldHex)) {
  console.error('Thiếu CCCD_ENCRYPTION_KEY_OLD (64 ký tự hex) trong .env: đặt khóa cũ vào biến này.');
  process.exit(1);
}
if (oldHex.toLowerCase() === env.CCCD_ENCRYPTION_KEY.toLowerCase()) {
  console.error('CCCD_ENCRYPTION_KEY_OLD trùng CCCD_ENCRYPTION_KEY: hãy đặt khóa MỚI vào CCCD_ENCRYPTION_KEY.');
  process.exit(1);
}
const OLD_KEY = Buffer.from(oldHex, 'hex');
const NEW_KEY = Buffer.from(env.CCCD_ENCRYPTION_KEY, 'hex');

// Cùng định dạng với src/lib/cccd-crypto.ts: IV 12 byte + thẻ 16 byte + dữ liệu
function decryptWith(key: Buffer, blob: Buffer, label: CccdLabel): Buffer {
  const iv = blob.subarray(0, 12);
  const tag = blob.subarray(12, 28);
  const d = createDecipheriv('aes-256-gcm', key, iv);
  d.setAAD(Buffer.from(label));
  d.setAuthTag(tag);
  return Buffer.concat([d.update(blob.subarray(28)), d.final()]);
}
const tryDecrypt = (key: Buffer, blob: Buffer, label: CccdLabel) => {
  try { return decryptWith(key, blob, label); } catch { return null; }
};

async function main() {
  const rows = await prisma.shopIdentity.findMany({ orderBy: { id_shop: 'asc' } });
  console.log(`${DRY_RUN ? '[chạy thử] ' : ''}Có ${rows.length} hồ sơ CCCD`);
  let rotated = 0, skipped = 0, failed = 0;

  for (const row of rows) {
    const numberBlob = Buffer.from(row.cccd_number_enc, 'base64');
    if (tryDecrypt(NEW_KEY, numberBlob, 'cccd-number')) {
      console.log(`- shop ${row.id_shop}: đã ở khóa mới, bỏ qua`);
      skipped++;
      continue;
    }
    const uploaded: string[] = [];
    try {
      const number = tryDecrypt(OLD_KEY, numberBlob, 'cccd-number');
      if (!number) throw new Error('số CCCD không giải mã được bằng khóa cũ');
      const front = tryDecrypt(OLD_KEY, await getPrivate(row.front_public_id), 'cccd-front');
      const back = tryDecrypt(OLD_KEY, await getPrivate(row.back_public_id), 'cccd-back');
      if (!front || !back) throw new Error('ảnh CCCD không giải mã được bằng khóa cũ');

      if (DRY_RUN) {
        console.log(`- shop ${row.id_shop}: giải mã được bằng khóa cũ`);
        rotated++;
        continue;
      }
      // encryptBuffer / encryptText dùng CCCD_ENCRYPTION_KEY (khóa mới)
      const newFront = await putPrivate(encryptBuffer(front, 'cccd-front'), FOLDER); uploaded.push(newFront);
      const newBack = await putPrivate(encryptBuffer(back, 'cccd-back'), FOLDER); uploaded.push(newBack);
      // Cập nhật có điều kiện: chỉ ghi khi hồ sơ chưa bị đổi trong lúc chạy (ví dụ chủ shop vừa gửi lại CCCD)
      const { count } = await prisma.shopIdentity.updateMany({
        where: { id_shop: row.id_shop, cccd_number_enc: row.cccd_number_enc, front_public_id: row.front_public_id, back_public_id: row.back_public_id },
        data: { cccd_number_enc: encryptText(number.toString('utf8'), 'cccd-number'), front_public_id: newFront, back_public_id: newBack },
      });
      if (count === 0) throw new Error('hồ sơ vừa bị thay đổi trong lúc chạy, hãy chạy lại');
      uploaded.length = 0; // đã ghi CSDL: ảnh mới là ảnh chính thức
      await deletePrivate([row.front_public_id, row.back_public_id]);
      console.log(`- shop ${row.id_shop}: đã chuyển sang khóa mới`);
      rotated++;
    } catch (err) {
      failed++;
      console.error(`- shop ${row.id_shop}: LỖI, giữ nguyên dữ liệu cũ (${(err as Error).message})`);
      if (uploaded.length) await deletePrivate(uploaded);
    }
  }
  console.log(`\nKết quả: ${DRY_RUN ? 'giải mã được' : 'đã chuyển'} ${rotated}, bỏ qua ${skipped}, lỗi ${failed}`);
  if (failed) {
    console.log('Còn hồ sơ lỗi: GIỮ LẠI CCCD_ENCRYPTION_KEY_OLD, sửa lỗi rồi chạy lại.');
    process.exitCode = 1;
  } else if (!DRY_RUN) {
    console.log('Xong. Giờ có thể xóa dòng CCCD_ENCRYPTION_KEY_OLD khỏi .env.');
  }
}

main().finally(() => prisma.$disconnect());
