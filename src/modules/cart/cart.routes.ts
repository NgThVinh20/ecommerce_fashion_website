import { Router } from 'express';
import { BUYER_ROLES, requireAuth, requireRole } from '../../middlewares/auth';
import * as cartController from './cart.controller';

// /cart: người mua (CUSTOMER, SELLER). ADMIN không có giỏ hàng
export const cartRoutes = Router();
cartRoutes.use(requireAuth, requireRole(...BUYER_ROLES));

cartRoutes.get('/', cartController.getCart);
cartRoutes.delete('/', cartController.clearCart);
cartRoutes.post('/items', cartController.addItem);
cartRoutes.patch('/items/:id', cartController.updateItem);
cartRoutes.delete('/items/:id', cartController.removeItem);