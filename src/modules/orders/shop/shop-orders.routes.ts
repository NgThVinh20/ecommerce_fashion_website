import { Router } from 'express';
import * as shopOrderController from './shop-orders.controller';

// người bán: /seller/orders (đã qua requireAuth + SELLER + requireActiveShop ở seller.route.ts)
export const sellerOrderRoutes = Router();
sellerOrderRoutes.get('/', shopOrderController.list);
sellerOrderRoutes.get('/:id', shopOrderController.getDetail);
sellerOrderRoutes.patch('/:id/confirm', shopOrderController.confirm);
sellerOrderRoutes.patch('/:id/ship', shopOrderController.ship);       // giao cho đơn vị vận chuyển
sellerOrderRoutes.patch('/:id/cancel', shopOrderController.cancel);
