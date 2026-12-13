import { Router } from 'express';
import { requireAuth, requireRole } from '../middlewares/auth';
import { requireActiveShop } from '../middlewares/activeShop';
import { sellerShopRoutes } from '../modules/shops/seller/seller-shops.routes';
import { sellerProductRoutes } from '../modules/products/shop/shop-products.routes';
import { sellerShopCategoryRoutes } from '../modules/categories/shop/shop-categories.routes';
import { sellerOrderRoutes } from '../modules/orders/shop/shop-orders.routes';
import { sellerVoucherRoutes } from '../modules/vouchers/vouchers.routes';
import { sellerWalletRoutes, sellerWithdrawalRoutes } from '../modules/wallet/shop/shop-wallet.routes';
import { sellerStatsRoutes } from '../modules/stats/stats.routes';

export const sellerRoutes = Router();

sellerRoutes.use(requireAuth, requireRole('SELLER'), requireActiveShop);

sellerRoutes.use('/stats', sellerStatsRoutes);
sellerRoutes.use('/shop', sellerShopRoutes);
sellerRoutes.use('/products', sellerProductRoutes);
sellerRoutes.use('/shop-categories', sellerShopCategoryRoutes);
sellerRoutes.use('/orders', sellerOrderRoutes);
sellerRoutes.use('/vouchers', sellerVoucherRoutes);
sellerRoutes.use('/wallet', sellerWalletRoutes);
sellerRoutes.use('/withdrawals', sellerWithdrawalRoutes);
