import { Router } from 'express';
import { authRoutes } from '../modules/auth/auth.routes';
import { categoryRoutes } from '../modules/categories/categories.routes';
import { publicProductRoutes } from '../modules/products/products.routes';
import { adminRoutes } from './admin.routes';
import { shopRoutes } from '../modules/shops/shops.routes';
import { sellerRoutes } from './seller.route';
import { cartRoutes } from '../modules/cart/cart.routes';
import { orderRoutes } from '../modules/orders/orders.routes';
export const apiRoutes = Router();
apiRoutes.use('/admin', adminRoutes);
apiRoutes.use('/seller', sellerRoutes);
apiRoutes.use('/auth', authRoutes);

apiRoutes.use('/categories', categoryRoutes);
apiRoutes.use('/products', publicProductRoutes);
apiRoutes.use('/shops', shopRoutes);
apiRoutes.use('/cart', cartRoutes);
apiRoutes.use('/orders', orderRoutes);
