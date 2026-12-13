import { Router } from 'express';
import * as statsController from './stats.controller';

// /seller/stats (đã qua requireAuth + SELLER + requireActiveShop ở seller.route.ts)
export const sellerStatsRoutes = Router();
sellerStatsRoutes.get('/', statsController.seller);

// /admin/stats (đã qua requireAuth + ADMIN ở admin.routes.ts)
export const adminStatsRoutes = Router();
adminStatsRoutes.get('/', statsController.admin);
