
// Đọc và kiểm tra biến môi trường từ file .env.

import 'dotenv/config'; 
import { z } from 'zod';

// Khai báo các biến bắt buộc và kiểu dữ liệu 
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3000),           
  DATABASE_URL: z.string().min(1),                    
  REDIS_URL: z.string().min(1),                       
  JWT_SECRET: z.string().min(32, 'JWT_SECRET phải dài ít nhất 32 ký tự'),
  JWT_EXPIRES_IN: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),         

  // Gửi email (Gmail SMTP). Để trống SMTP_USER / SMTP_PASS khi phát triển: mã OTP sẽ in ra terminal.
  SMTP_HOST: z.string().default('smtp.gmail.com'),
  SMTP_PORT: z.coerce.number().int().positive().default(465),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().optional(),

  // Cloudinary: lưu ảnh sản phẩm (lấy ở trang Dashboard của Cloudinary)
  CLOUDINARY_CLOUD_NAME: z.string().min(1, 'Thiếu CLOUDINARY_CLOUD_NAME'),
  CLOUDINARY_API_KEY: z.string().min(1, 'Thiếu CLOUDINARY_API_KEY'),
  CLOUDINARY_API_SECRET: z.string().min(1, 'Thiếu CLOUDINARY_API_SECRET'),
  // Đặt hàng: thời hạn thanh toán đơn VNPAY (phút) và phí ship cố định mỗi đơn con (đồng)
  ORDER_PAYMENT_TIMEOUT_MINUTES: z.coerce.number().positive().default(15),
  SHIPPING_FEE: z.coerce.number().int().min(0).default(30000),

  // VNPay sandbox (đăng ký tại sandbox.vnpayment.vn/devreg). Bỏ trống thì không tạo được link thanh toán.
  VNP_TMN_CODE: z.string().optional(),
  VNP_HASH_SECRET: z.string().optional(),
  VNP_URL: z.string().url().default('https://sandbox.vnpayment.vn/paymentv2/vpcpay.html'),
  VNP_RETURN_URL: z.string().url().default('http://localhost:3000/api/v1/payments/vnpay/return'),
  VNP_API_URL: z.string().url().default('https://sandbox.vnpayment.vn/merchant_webapi/api/transaction'), // API hoàn tiền

  // Giao hàng (đơn vị vận chuyển giả lập): chuỗi bí mật ký webhook; số ngày chờ trước khi tự hoàn tất đơn đã giao
  SHIPPING_WEBHOOK_SECRET: z.string().min(16, 'SHIPPING_WEBHOOK_SECRET tối thiểu 16 ký tự').optional(),
  AUTO_COMPLETE_DAYS: z.coerce.number().positive().default(3),

  // Rút tiền của người bán (đồng): phí từ lần thứ 2 trong tháng, hạn mức mỗi ngày, số tiền tối thiểu mỗi lần
  WITHDRAWAL_FEE: z.coerce.number().int().min(0).default(5000),
  WITHDRAWAL_DAILY_LIMIT: z.coerce.number().int().positive().default(50_000_000),
  WITHDRAWAL_MIN_AMOUNT: z.coerce.number().int().positive().default(50_000),

  // Mã hóa CCCD (AES-256-GCM): khóa 32 byte dạng 64 ký tự hex. Tạo bằng lệnh:
  //   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  // Mất khóa thì không giải mã lại được CCCD đã lưu; không đưa khóa lên git.
  CCCD_ENCRYPTION_KEY: z.string().regex(/^[0-9a-fA-F]{64}$/, 'CCCD_ENCRYPTION_KEY phải gồm đúng 64 ký tự hex (32 byte)'),
  // Tùy chọn: lưu ảnh CCCD đã mã hóa vào thư mục trên máy thay vì Cloudinary (phát triển / kiểm thử không có mạng)
  PRIVATE_STORAGE_DIR: z.string().optional(),

  // Giới hạn số request. Đặt RATE_LIMIT_ENABLED=false khi chạy Postman Runner hoặc kịch bản kiểm thử gọi dồn dập.
  RATE_LIMIT_ENABLED: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
  RATE_LIMIT_WRITE_PER_MINUTE: z.coerce.number().int().positive().default(60),     // mỗi người / IP, mọi API ghi
  RATE_LIMIT_AUTH_PER_15_MIN: z.coerce.number().int().positive().default(20),      // mỗi IP, đăng ký / đăng nhập / OTP
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Biến môi trường không hợp lệ:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = parsed.data;
