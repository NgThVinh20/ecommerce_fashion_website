import { Router } from 'express';
import * as adminShopController from './admin-shops.controller';

// admin: /admin/shops (đã qua requireAuth + ADMIN ở admin.routes.ts)
export const adminShopRoutes = Router();
adminShopRoutes.get('/', adminShopController.list);
adminShopRoutes.get('/:id', adminShopController.getDetail);
adminShopRoutes.patch('/:id/approve', adminShopController.approve);
adminShopRoutes.patch('/:id/reject', adminShopController.reject);
adminShopRoutes.patch('/:id/lock', adminShopController.lock);
adminShopRoutes.patch('/:id/unlock', adminShopController.unlock);
