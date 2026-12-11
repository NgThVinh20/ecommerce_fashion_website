import { z } from 'zod';

// Số di động Việt Nam: 10 số bắt đầu bằng 0, nhận cả dạng +84 (tự đổi về 0...)
const phoneNumberField = z
  .string()
  .trim()
  .regex(/^(0|\+84)\d{9}$/, 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0 hoặc +84')
  .transform((v) => (v.startsWith('+84') ? `0${v.slice(3)}` : v));

// Mật khẩu: 8–72 ký tự (bcrypt chỉ dùng 72 byte đầu)
const passwordField = z.string().min(8).max(72);

export const registerSchema = z.object({
  fullname: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  password: passwordField,
  phone_number: phoneNumberField,
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

// tự động tạo kiểu tương ứng
export const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});
// Gửi lại mã xác thực email
export const sendEmailOtpSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
});

// Xác thực email: email + mã OTP đúng 6 chữ số
export const verifyEmailOtpSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  otp: z.string().trim().regex(/^\d{6}$/, 'Mã OTP gồm 6 chữ số'),
});

// Quên mật khẩu: gửi mã OTP đặt lại mật khẩu về email
export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
});

// Đặt lại mật khẩu bằng mã OTP
export const resetPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  otp: z.string().trim().regex(/^\d{6}$/, 'Mã OTP gồm 6 chữ số'),
  new_password: passwordField,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;