import { Router } from 'express';
import { BUYER_ROLES, requireAuth, requireRole } from '../../middlewares/auth';
import * as orderController from './orders.controller';
import * as paymentController from '../payments/payments.controller';

// /orders: người mua (CUSTOMER, SELLER). ADMIN xem đơn ở /admin/orders.
export const orderRoutes = Router();
orderRoutes.use(requireAuth, requireRole(...BUYER_ROLES));

orderRoutes.post('/preview', orderController.preview);
orderRoutes.post('/', orderController.create);
orderRoutes.get('/', orderController.listMine);
orderRoutes.get('/:id', orderController.getMine);
orderRoutes.patch('/sub-orders/:id/cancel', orderController.cancel);
orderRoutes.patch('/sub-orders/:id/complete', orderController.complete); // "Đã nhận hàng"
orderRoutes.post('/:id/payments/vnpay', paymentController.createVnpayUrl);
