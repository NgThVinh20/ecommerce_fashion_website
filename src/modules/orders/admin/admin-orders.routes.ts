import { Router } from 'express';
import * as adminOrderController from './admin-orders.controller';

// admin: /admin/orders (đã qua requireAuth + ADMIN ở admin.routes.ts)
export const adminOrderRoutes = Router();
adminOrderRoutes.get('/', adminOrderController.list);
adminOrderRoutes.get('/:id', adminOrderController.getDetail);
