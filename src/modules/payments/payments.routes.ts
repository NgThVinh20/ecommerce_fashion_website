import { Router } from 'express';
import * as paymentController from './payments.controller';

// /payments: VNPay gọi vào, không có token. An toàn nhờ kiểm tra chữ ký HMAC-SHA512 trong từng request.
// Route tạo link thanh toán của người mua nằm ở orders.routes.ts: POST /orders/:id/payments/vnpay
export const paymentRoutes = Router();
paymentRoutes.get('/vnpay/ipn', paymentController.vnpayIpn);
paymentRoutes.get('/vnpay/return', paymentController.vnpayReturn);
