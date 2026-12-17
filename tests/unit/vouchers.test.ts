import { describe, expect, it } from 'vitest';
import {
  allocate,
  applyVouchers,
  discountOf,
  voucherState,
  type CheckoutVoucher,
} from '../../src/modules/vouchers/vouchers.common';
import { D, nums } from './helpers';

const voucher = (over: Partial<CheckoutVoucher>): CheckoutVoucher =>
  ({
    id_voucher: 1,
    scope: 'PLATFORM',
    id_shop: null,
    code: 'SAN50',
    name: 'Giảm 50k',
    discount_type: 'FIXED',
    discount_value: D(50_000),
    max_discount: null,
    min_order_value: D(0),
    usage_limit: 100,
    used_count: 0,
    start_at: new Date('2026-01-01'),
    end_at: new Date('2027-01-01'),
    ...over,
  }) as CheckoutVoucher;

const group = (id_shop: number, items: number, commission = 0) => ({
  shop: { id_shop },
  items_total: D(items),
  commission_amount: D(commission),
});

describe('allocate (phương pháp phần dư lớn nhất)', () => {
  it('ví dụ trong báo cáo: 50.000đ chia theo 300k, 200k, 100k', () => {
    expect(nums(allocate(D(50_000), [D(300_000), D(200_000), D(100_000)]))).toEqual([25_000, 16_667, 8_333]);
  });

  it('chia đều 50.000đ cho ba phần bằng nhau: phần lẻ cộng cho các phần đầu', () => {
    expect(nums(allocate(D(50_000), [D(1), D(1), D(1)]))).toEqual([16_667, 16_667, 16_666]);
  });

  it('tổng các phần luôn đúng bằng số tiền cần chia', () => {
    const cases: [number, number[]][] = [
      [99_999, [123_457, 98_765, 1, 50_000]],
      [7, [3, 3, 3]],
      [1, [500_000, 500_000]],
      [123_456, [10_001, 20_003, 30_007, 40_009, 50_021]],
    ];
    for (const [total, weights] of cases) {
      const parts = allocate(D(total), weights.map(D));
      expect(parts.reduce((a, b) => a + b.toNumber(), 0)).toBe(total);
      parts.forEach((p) => expect(Number.isInteger(p.toNumber())).toBe(true));
    }
  });

  it('không phần nào vượt trọng số của nó khi tổng tiền không vượt tổng trọng số', () => {
    const weights = [D(10), D(1), D(1)];
    allocate(D(12), weights).forEach((p, i) => expect(p.lte(weights[i])).toBe(true));
  });

  it('tổng trọng số bằng 0 thì mọi phần bằng 0', () => {
    expect(nums(allocate(D(1000), [D(0), D(0)]))).toEqual([0, 0]);
  });
});

describe('discountOf', () => {
  it('giảm cố định không vượt số tiền gốc', () => {
    expect(discountOf(voucher({ discount_value: D(50_000) }), D(30_000)).toNumber()).toBe(30_000);
  });

  it('giảm phần trăm làm tròn đến đồng (0,5 làm tròn lên)', () => {
    const v = voucher({ discount_type: 'PERCENT', discount_value: D(10) });
    expect(discountOf(v, D(123_455)).toNumber()).toBe(12_346); // 12.345,5 -> 12.346
    expect(discountOf(v, D(123_454)).toNumber()).toBe(12_345); // 12.345,4 -> 12.345
  });

  it('giảm phần trăm không vượt mức tối đa', () => {
    const v = voucher({ discount_type: 'PERCENT', discount_value: D(50), max_discount: D(40_000) });
    expect(discountOf(v, D(200_000)).toNumber()).toBe(40_000);
  });
});

describe('applyVouchers', () => {
  it('voucher sàn chia xuống các đơn con theo tiền hàng sau voucher shop, tổng đúng bằng số giảm', () => {
    const shopV = voucher({ id_voucher: 2, scope: 'SHOP', id_shop: 1, code: 'SHOP1', discount_value: D(20_000) });
    const { groups } = applyVouchers([group(1, 120_000), group(2, 200_000), group(3, 80_000)], [voucher({}), shopV]);
    expect(nums(groups.map((g) => g.shop_discount))).toEqual([20_000, 0, 0]);
    const shares = nums(groups.map((g) => g.platform_discount));
    expect(shares.reduce((a, b) => a + b, 0)).toBe(50_000);
    // sau voucher shop, tiền hàng là 100k : 200k : 80k; phần lẻ ,89 và ,79 lớn nhất nên được cộng 1 đồng
    expect(shares).toEqual([13_158, 26_316, 10_526]);
  });

  it('voucher shop không vượt phần người bán nhận (tiền hàng trừ hoa hồng)', () => {
    const shopV = voucher({ scope: 'SHOP', id_shop: 1, code: 'SHOP1', discount_value: D(100_000) });
    const { groups } = applyVouchers([group(1, 100_000, 10_000)], [shopV]);
    expect(groups[0].shop_discount.toNumber()).toBe(90_000);
  });

  it('hai voucher sàn trong một đơn bị từ chối', () => {
    expect(() => applyVouchers([group(1, 100_000)], [voucher({}), voucher({ id_voucher: 9, code: 'SAN2' })])).toThrow(
      expect.objectContaining({ code: 'DUPLICATE_VOUCHER' }),
    );
  });

  it('voucher shop của gian hàng không có trong đơn bị từ chối', () => {
    const shopV = voucher({ scope: 'SHOP', id_shop: 99, code: 'KHAC' });
    expect(() => applyVouchers([group(1, 100_000)], [shopV])).toThrow(
      expect.objectContaining({ code: 'VOUCHER_NOT_APPLICABLE' }),
    );
  });

  it('đơn chưa đạt giá trị tối thiểu bị từ chối', () => {
    expect(() => applyVouchers([group(1, 100_000)], [voucher({ min_order_value: D(150_000) })])).toThrow(
      expect.objectContaining({ code: 'VOUCHER_MIN_ORDER_NOT_MET' }),
    );
  });

  it('không có voucher thì không giảm gì', () => {
    const r = applyVouchers([group(1, 100_000), group(2, 50_000)], []);
    expect(r.platform_voucher).toBeNull();
    expect(nums(r.groups.map((g) => g.platform_discount))).toEqual([0, 0]);
  });
});

describe('voucherState', () => {
  const v = { start_at: new Date('2026-12-01T00:00:00Z'), end_at: new Date('2026-12-31T00:00:00Z') };
  it('trước, trong và sau thời gian hiệu lực', () => {
    expect(voucherState(v, new Date('2026-11-30T23:59:59Z'))).toBe('UPCOMING');
    expect(voucherState(v, new Date('2026-12-01T00:00:00Z'))).toBe('ONGOING');
    expect(voucherState(v, new Date('2026-12-31T00:00:00Z'))).toBe('ENDED');
  });
});
