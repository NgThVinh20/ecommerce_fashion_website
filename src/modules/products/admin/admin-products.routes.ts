import { Router } from 'express';
import * as adminProductController from './admin-products.controller';

// admin: /admin/products (đã qua requireAuth + ADMIN ở admin.routes.ts)
export const adminProductRoutes = Router();
adminProductRoutes.get('/', adminProductController.list);
adminProductRoutes.get('/by-shop', adminProductController.listByShop); // gom theo shop (phải đứng trước /:id)
adminProductRoutes.get('/:id', adminProductController.getDetail);
adminProductRoutes.patch('/:id/ban', adminProductController.ban);
adminProductRoutes.patch('/:id/unban', adminProductController.unban);
