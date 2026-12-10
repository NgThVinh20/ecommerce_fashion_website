import { Router } from 'express';
import * as shippingController from './shipping.controller';

// /shipping: đơn vị vận chuyển gọi vào, không có token. An toàn nhờ kiểm tra chữ ký HMAC-SHA256 trong từng request.
// Người bán giao hàng: PATCH /seller/orders/:id/ship. Người mua nhận hàng: PATCH /orders/sub-orders/:id/complete.
export const shippingRoutes = Router();
shippingRoutes.post('/webhook', shippingController.webhook);
