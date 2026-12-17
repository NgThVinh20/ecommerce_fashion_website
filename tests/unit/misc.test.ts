import { describe, expect, it } from 'vitest';
import { generateOrderCode, subOrderTotal } from '../../src/modules/orders/orders.common';
import { moneyStatus, vnDayStart, vnMonthStart } from '../../src/modules/wallet/wallet.common';
import { slugify, toSearchText } from '../../src/lib/slug';
import { guessProvince } from '../../src/lib/provinces';
import { D } from './helpers';

describe('Đơn hàng', () => {
  it('mã đơn có dạng DH + yyMMdd + 6 ký tự, không có ký tự dễ nhầm (0, O, 1, I)', () => {
    const code = generateOrderCode(new Date('2026-12-17T05:00:00Z'));
    expect(code).toMatch(/^DH261217[A-HJ-NP-Z2-9]{6}$/);
  });

  it('số người mua trả cho đơn con = tiền hàng + phí ship - giảm giá shop - giảm giá sàn', () => {
    const total = subOrderTotal({
      items_total: D(300_000),
      shipping_fee: D(30_000),
      shop_discount: D(20_000),
      platform_discount: D(25_000),
    });
    expect(total.toNumber()).toBe(285_000);
  });
});

describe('Ví người bán', () => {
  it('trạng thái tiền theo trạng thái đơn con', () => {
    expect(moneyStatus('PENDING')).toBe('NOT_YET');
    expect(moneyStatus('SHIPPING')).toBe('NOT_YET');
    expect(moneyStatus('DELIVERED')).toBe('PENDING');
    expect(moneyStatus('COMPLETED')).toBe('AVAILABLE');
    expect(moneyStatus('CANCELLED')).toBe('NONE');
    expect(moneyStatus('RETURNED')).toBe('NONE');
  });

  it('đầu ngày theo giờ Việt Nam (hạn mức rút tiền tính theo ngày Việt Nam)', () => {
    // 23:30 ngày 16/12 giờ UTC là 06:30 ngày 17/12 giờ Việt Nam
    expect(vnDayStart(new Date('2026-12-16T23:30:00Z')).toISOString()).toBe('2026-12-16T17:00:00.000Z');
    // 16:59 UTC vẫn là ngày 16/12 giờ Việt Nam (23:59)
    expect(vnDayStart(new Date('2026-12-16T16:59:00Z')).toISOString()).toBe('2026-12-15T17:00:00.000Z');
  });

  it('đầu tháng theo giờ Việt Nam (phí rút tính từ lần thứ hai trong tháng)', () => {
    expect(vnMonthStart(new Date('2026-12-17T05:00:00Z')).toISOString()).toBe('2026-11-30T17:00:00.000Z');
    // 18:00 UTC ngày 31/12 đã là 01:00 ngày 1/1 giờ Việt Nam
    expect(vnMonthStart(new Date('2026-12-31T18:00:00Z')).toISOString()).toBe('2026-12-31T17:00:00.000Z');
  });
});

describe('Chuỗi tiếng Việt', () => {
  it('slug bỏ dấu, chữ thường, nối bằng gạch ngang', () => {
    expect(slugify('  Áo Thun Đỏ Cổ Tròn!! ')).toBe('ao-thun-do-co-tron');
  });

  it('chuỗi tìm kiếm bỏ dấu và gộp khoảng trắng', () => {
    expect(toSearchText('Áo   Thun  Đỏ')).toBe('ao thun do');
  });

  it('đoán tỉnh thành từ cuối địa chỉ', () => {
    expect(guessProvince('12 Nguyễn Trãi, Thanh Xuân, Hà Nội')).toBe('Hà Nội');
    expect(guessProvince('45 Lê Lợi, Quận 1, TP Hồ Chí Minh')).toBe('TP. Hồ Chí Minh');
    expect(guessProvince('Không rõ địa chỉ')).toBeNull();
  });
});
