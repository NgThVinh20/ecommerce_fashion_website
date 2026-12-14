import { Router } from 'express';
import { optionalAuth } from '../middlewares/auth';
import { writeLimiter } from '../middlewares/rateLimit';
import { authRoutes } from '../modules/auth/auth.routes';
import { categoryRoutes } from '../modules/categories/categories.routes';
import { publicProductRoutes } from '../modules/products/products.routes';
import { adminRoutes } from './admin.routes';
import { shopRoutes } from '../modules/shops/shops.routes';
import { sellerRoutes } from './seller.route';
import { cartRoutes } from '../modules/cart/cart.routes';
import { orderRoutes } from '../modules/orders/orders.routes';
import { paymentRoutes } from '../modules/payments/payments.routes';
import { publicVoucherRoutes } from '../modules/vouchers/vouchers.routes';
import { shippingRoutes } from '../modules/shipping/shipping.routes';
import { reviewRoutes } from '../modules/reviews/reviews.routes';
import { bankRoutes } from '../modules/banks/banks.routes';
export const apiRoutes = Router();

// Giới hạn request cho mọi API ghi dữ liệu; optionalAuth đọc token (nếu có) để đếm theo người dùng thay vì theo IP
apiRoutes.use(optionalAuth, writeLimiter);

apiRoutes.use('/admin', adminRoutes);
apiRoutes.use('/seller', sellerRoutes);
apiRoutes.use('/auth', authRoutes);

apiRoutes.use('/categories', categoryRoutes);
apiRoutes.use('/products', publicProductRoutes);
apiRoutes.use('/shops', shopRoutes);
apiRoutes.use('/cart', cartRoutes);
apiRoutes.use('/orders', orderRoutes);
apiRoutes.use('/payments', paymentRoutes);
apiRoutes.use('/vouchers', publicVoucherRoutes);
apiRoutes.use('/shipping', shippingRoutes);
apiRoutes.use('/reviews', reviewRoutes);
apiRoutes.use('/banks', bankRoutes);
