import { defineConfig } from 'vitest/config';

// Kiểm thử đơn vị: chỉ các hàm thuần (tính tiền, phân bổ voucher, phí vận chuyển, chữ ký, mã hóa),
// không cần PostgreSQL hay Redis đang chạy.
// Biến môi trường dưới đây là giá trị giả chỉ dùng khi chạy test (không phải khóa thật);
// src/config/env.ts bắt buộc có chúng, và dotenv không ghi đè biến đã có nên .env thật không được dùng.
const fake = (ch: string, n: number) => ch.repeat(n);

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['tests/setup.ts'],
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
      REDIS_URL: 'redis://localhost:6379',
      JWT_SECRET: fake('j', 32),
      CLOUDINARY_CLOUD_NAME: 'test',
      CLOUDINARY_API_KEY: 'test',
      CLOUDINARY_API_SECRET: 'test',
      VNP_TMN_CODE: 'TESTCODE',
      VNP_HASH_SECRET: fake('v', 32),
      SHIPPING_WEBHOOK_SECRET: fake('s', 32),
      CCCD_ENCRYPTION_KEY: fake('0', 64),
    },
  },
});
