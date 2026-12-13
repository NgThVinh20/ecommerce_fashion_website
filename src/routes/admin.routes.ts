import { Router } from 'express';
import { requireAuth, requireRole } from '../middlewares/auth';
import { adminCategoryRoutes } from '../modules/categories/admin/admin-categories.routes';
import { adminShopRoutes } from '../modules/shops/admin/admin-shops.routes';
import { adminProductRoutes } from '../modules/products/admin/admin-products.routes';
import { adminOrderRoutes } from '../modules/orders/admin/admin-orders.routes';
import { adminVoucherRoutes } from '../modules/vouchers/vouchers.routes';
import { adminWithdrawalRoutes } from '../modules/wallet/admin/admin-withdrawals.routes';
import { adminReviewRoutes } from '../modules/reviews/admin/admin-reviews.routes';
import { adminShippingMethodRoutes } from '../modules/shipping/admin-shipping-methods.routes';
import { adminStatsRoutes } from '../modules/stats/stats.routes';

export const adminRoutes = Router();

// Kiểm tra quyền 1 lần cho mọi API /admin/...
adminRoutes.use(requireAuth, requireRole('ADMIN'));

adminRoutes.use('/stats', adminStatsRoutes);
adminRoutes.use('/categories', adminCategoryRoutes);
adminRoutes.use('/shops', adminShopRoutes);
adminRoutes.use('/products', adminProductRoutes);
adminRoutes.use('/orders', adminOrderRoutes);
adminRoutes.use('/vouchers', adminVoucherRoutes);
adminRoutes.use('/withdrawals', adminWithdrawalRoutes);
adminRoutes.use('/reviews', adminReviewRoutes);
adminRoutes.use('/shipping-methods', adminShippingMethodRoutes);
