import { describe, expect, it } from 'vitest';
import { buildParcel, calcShippingFee, type MethodPricing, type ParcelItem } from '../../src/lib/shipping-fee';
import { D } from './helpers';

const item = (over: Partial<ParcelItem> = {}): ParcelItem => ({
  weight_g: 300,
  length_cm: 30,
  width_cm: 20,
  height_cm: 2,
  goods_type: 'NORMAL',
  quantity: 1,
  ...over,
});

const method: MethodPricing = {
  base_fee: D(20_000),
  base_weight_g: 1000,
  extra_fee_per_500g: D(5_000),
  fragile_surcharge: D(10_000),
  bulky_surcharge: D(15_000),
  max_weight_g: 20_000,
};

describe('buildParcel', () => {
  it('cộng cân nặng theo số lượng, chồng chiều cao, lấy dài rộng lớn nhất', () => {
    const p = buildParcel([item({ quantity: 2 }), item({ length_cm: 40, width_cm: 10, height_cm: 5, weight_g: 500 })]);
    expect(p.weight_g).toBe(1100);
    expect([p.length_cm, p.width_cm, p.height_cm]).toEqual([40, 20, 9]);
  });

  it('cân nặng tính phí là số lớn hơn giữa cân nặng thực và cân nặng quy đổi thể tích', () => {
    // 50 x 40 x 30 cm = 60.000 cm³ / 6000 = 10 kg, lớn hơn 1 kg thực
    const p = buildParcel([item({ weight_g: 1000, length_cm: 50, width_cm: 40, height_cm: 30 })]);
    expect(p.chargeable_g).toBe(10_000);
  });

  it('loại hàng của kiện: cồng kềnh ưu tiên hơn dễ vỡ', () => {
    expect(buildParcel([item({ goods_type: 'FRAGILE' })]).goods_type).toBe('FRAGILE');
    expect(buildParcel([item({ goods_type: 'FRAGILE' }), item({ goods_type: 'BULKY' })]).goods_type).toBe('BULKY');
  });
});

describe('calcShippingFee', () => {
  const parcel = (chargeable_g: number, flags: { has_fragile?: boolean; has_bulky?: boolean } = {}) => ({
    ...buildParcel([item()]),
    chargeable_g,
    has_fragile: false,
    has_bulky: false,
    ...flags,
  });

  it('trong mức cơ bản chỉ tính phí cơ bản', () => {
    expect(calcShippingFee(method, parcel(1000))?.toNumber()).toBe(20_000);
  });

  it('mỗi 500 g vượt mức (làm tròn lên) cộng thêm một bậc phí', () => {
    expect(calcShippingFee(method, parcel(1001))?.toNumber()).toBe(25_000);
    expect(calcShippingFee(method, parcel(2000))?.toNumber()).toBe(30_000);
    expect(calcShippingFee(method, parcel(2001))?.toNumber()).toBe(35_000);
  });

  it('cộng phụ phí hàng dễ vỡ và cồng kềnh', () => {
    expect(calcShippingFee(method, parcel(1000, { has_fragile: true, has_bulky: true }))?.toNumber()).toBe(45_000);
  });

  it('vượt cân nặng tối đa của phương thức thì trả null', () => {
    expect(calcShippingFee(method, parcel(20_001))).toBeNull();
    expect(calcShippingFee(method, parcel(20_000))).not.toBeNull();
  });
});
