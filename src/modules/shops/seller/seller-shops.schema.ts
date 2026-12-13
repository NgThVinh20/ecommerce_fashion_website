import { z } from 'zod';
import { PROVINCES } from '../../../lib/provinces';
import { cccdNumberSchema } from '../shop-identity.service';


const toBankName = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toUpperCase();


const shopInfo = {
  shop_name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(2000).optional(),
  address: z.string().trim().min(5).max(255),
  province: z.enum(PROVINCES, { message: 'Tỉnh/thành không hợp lệ' }).optional(),
  phone_number: z.string().trim().regex(/^0\d{9,10}$/, 'Số điện thoại không hợp lệ'),
};

const bankInfo= {
  bank_name: z.string().trim().min(2).max(100),
  bank_account_number: z.string().trim().regex(/^\d{6,20}$/, 'Số tài khoản gồm 6–20 chữ số'),
  bank_account_name: z.string().trim().min(2).max(100).transform(toBankName),
};

 //thông tin cơ bản + tên shop + mã số thuế + ngân hàng 
export const registerShopSchema = z.object({
  ...shopInfo,
  tax_code: z.string().trim().regex(/^\d{10}(-\d{3})?$/, 'Mã số thuế gồm 10 số, hoặc 10 số kèm -3 số mã chi nhánh'),
  ...bankInfo,
  cccd_number: cccdNumberSchema, // số CCCD của chủ shop (lưu mã hóa); kèm hai ảnh cccd_front, cccd_back
})

// Sau khi duyệt: sửa tên shop (30 ngày 1 lần), mô tả, địa chỉ, số điện thoại. Mã số thuế phải liên hệ admin.
// Sửa shop: gửi JSON, hoặc multipart/form-data khi kèm ảnh "logo", "cover".
// Phải có ít nhất một trường hoặc một ảnh (controller kiểm tra vì ảnh nằm ngoài body).
export const updateShopSchema = z.object(shopInfo).partial();

// Đổi tài khoản ngân hàng: phải nhập lại mật khẩu và mã OTP gửi về email
// Địa chỉ lấy hàng: đơn vị vận chuyển đến đây lấy hàng. Chưa điền thì hệ thống dùng địa chỉ và SĐT của shop
export const updatePickupSchema = z
  .object({
    pickup_contact_name: z.string().trim().min(2, 'Tên người liên hệ tối thiểu 2 ký tự').max(100),
    pickup_phone: z.string().trim().regex(/^0\d{9,10}$/, 'Số điện thoại không hợp lệ'),
    pickup_address: z.string().trim().min(10, 'Địa chỉ tối thiểu 10 ký tự').max(255),
    pickup_province: z.enum(PROVINCES),
    pickup_note: z.string().trim().max(255).nullish(),
  });

export const updateBankSchema = z.object({
  password: z.string().min(1),
  otp: z.string().trim().regex(/^\d{6}$/, 'Mã OTP gồm 6 chữ số'),
  ...bankInfo,
});

// Sửa hồ sơ đăng ký khi shop đang chờ duyệt hoặc bị từ chối: gửi trường nào sửa trường đó (giống lúc đăng ký).
// Phải có ít nhất một trường hoặc một ảnh CCCD (controller kiểm tra vì ảnh nằm ngoài body).
export const updateApplicationSchema = registerShopSchema.partial();

export type RegisterShopInput = z.infer<typeof registerShopSchema>;
export type UpdateShopInput = z.infer<typeof updateShopSchema>;
export type UpdatePickupInput = z.infer<typeof updatePickupSchema>;
export type UpdateBankInput = z.infer<typeof updateBankSchema>;
export type UpdateApplicationInput = z.infer<typeof updateApplicationSchema>;
