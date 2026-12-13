import { Router } from 'express';
import * as shopController from './shops.controller';
import { optionalAuth } from '../../middlewares/auth';
import { shopApplicationRoutes } from './seller/seller-shops.routes';
import { shopProductRoutes } from '../products/products.routes';
import * as shopCategoryController from '../categories/shop/shop-categories.controller';
import * as voucherController from '../vouchers/vouchers.controller';

// /shops
export const shopRoutes = Router();
shopRoutes.use(shopApplicationRoutes);
shopRoutes.get('/', shopController.search);                               // tìm shop theo tên, lọc theo tỉnh/thành
shopRoutes.get('/provinces', shopController.listProvinces);               // tỉnh/thành kèm số shop (phải đứng trước /:slug)                                    
shopRoutes.use('/:slug/products', shopProductRoutes);                     // sản phẩm công khai của shop

shopRoutes.get('/:slug/categories', shopCategoryController.listPublic);   // tab danh mục của shop
shopRoutes.get('/:slug/vouchers', optionalAuth, voucherController.listByShop); // voucher của shop đang diễn ra
shopRoutes.get('/:slug', shopController.getBySlug);                       // trang shop công khai
