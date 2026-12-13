// Tính kiện hàng và phí vận chuyển cho từng đơn con (mỗi shop một kiện).
// - Cân nặng thực = tổng (cân nặng × số lượng) của các món.
// - Kích thước kiện: dài và rộng lấy theo món lớn nhất, cao = tổng chiều cao các món xếp chồng.
// - Cân nặng quy đổi thể tích = dài × rộng × cao / 6000 (kg). Cân nặng tính phí = lớn hơn trong hai số.
// - Phí = phí cơ bản (đến base_weight_g) + phí mỗi 500g vượt mức (làm tròn lên) + phụ phí loại hàng (dễ vỡ / cồng kềnh).
import { Prisma } from '@prisma/client';
import type { GoodsType } from '@prisma/client';
import { AppError } from '../middlewares/errorHandler';

export const VOLUMETRIC_DIVISOR = 6000; // cm³ trên mỗi kg

export type ParcelItem = {
  weight_g: number; length_cm: number; width_cm: number; height_cm: number; goods_type: GoodsType; quantity: number;
};

export type Parcel = {
  weight_g: number;      // tổng cân nặng thực
  chargeable_g: number;  // cân nặng tính phí
  length_cm: number;
  width_cm: number;
  height_cm: number;
  goods_type: GoodsType; // BULKY > FRAGILE > NORMAL
  has_fragile: boolean;
  has_bulky: boolean;
};

export function buildParcel(items: ParcelItem[]): Parcel {
  let weight = 0, length = 0, width = 0, height = 0;
  let has_fragile = false, has_bulky = false;
  for (const i of items) {
    weight += i.weight_g * i.quantity;
    length = Math.max(length, i.length_cm);
    width = Math.max(width, i.width_cm);
    height += i.height_cm * i.quantity;
    if (i.goods_type === 'FRAGILE') has_fragile = true;
    if (i.goods_type === 'BULKY') has_bulky = true;
  }
  const volumetric = Math.ceil((length * width * height * 1000) / VOLUMETRIC_DIVISOR);
  return {
    weight_g: weight,
    chargeable_g: Math.max(weight, volumetric),
    length_cm: length, width_cm: width, height_cm: height,
    goods_type: has_bulky ? 'BULKY' : has_fragile ? 'FRAGILE' : 'NORMAL',
    has_fragile, has_bulky,
  };
}

export type MethodPricing = {
  base_fee: Prisma.Decimal; base_weight_g: number; extra_fee_per_500g: Prisma.Decimal;
  fragile_surcharge: Prisma.Decimal; bulky_surcharge: Prisma.Decimal; max_weight_g: number;
};

// null nếu kiện nặng quá mức tối đa của phương thức
export function calcShippingFee(m: MethodPricing, p: Parcel): Prisma.Decimal | null {
  if (p.chargeable_g > m.max_weight_g) return null;
  const steps = Math.max(0, Math.ceil((p.chargeable_g - m.base_weight_g) / 500));
  let fee = m.base_fee.add(m.extra_fee_per_500g.mul(steps));
  if (p.has_fragile) fee = fee.add(m.fragile_surcharge);
  if (p.has_bulky) fee = fee.add(m.bulky_surcharge);
  return fee;
}

export function overweightError(shopName: string, p: Parcel, m: { name: string; max_weight_g: number }) {
  return new AppError(422, 'SHIPPING_OVERWEIGHT',
    `Kiện hàng của ${shopName} nặng ${(p.chargeable_g / 1000).toFixed(1)}kg, vượt mức tối đa ${(m.max_weight_g / 1000).toFixed(0)}kg của ${m.name}. Hãy chọn phương thức khác hoặc giảm số lượng`);
}
