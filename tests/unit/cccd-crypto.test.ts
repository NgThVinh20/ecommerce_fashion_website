import { describe, expect, it } from 'vitest';
import { decryptBuffer, decryptText, encryptBuffer, encryptText, maskCccd } from '../../src/lib/cccd-crypto';

describe('Mã hóa CCCD (AES-256-GCM)', () => {
  it('mã hóa rồi giải mã ra đúng dữ liệu ban đầu', () => {
    const stored = encryptText('001203012345', 'cccd-number');
    expect(stored).not.toContain('001203012345');
    expect(decryptText(stored, 'cccd-number')).toBe('001203012345');
  });

  it('mỗi lần mã hóa cho kết quả khác nhau (vectơ khởi tạo ngẫu nhiên)', () => {
    expect(encryptText('001203012345', 'cccd-number')).not.toBe(encryptText('001203012345', 'cccd-number'));
  });

  it('giải mã với nhãn khác bị từ chối (dữ liệu ảnh mặt trước không dùng làm mặt sau được)', () => {
    const blob = encryptBuffer(Buffer.from('anh mat truoc'), 'cccd-front');
    expect(() => decryptBuffer(blob, 'cccd-back')).toThrow();
  });

  it('dữ liệu đã mã hóa bị sửa một byte thì giải mã thất bại', () => {
    const blob = encryptBuffer(Buffer.from('anh mat truoc'), 'cccd-front');
    blob[blob.length - 1] ^= 1;
    expect(() => decryptBuffer(blob, 'cccd-front')).toThrow();
  });

  it('chỉ hiện 4 số cuối', () => {
    expect(maskCccd('2345')).toBe('********2345');
  });
});
