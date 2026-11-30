import { Router } from 'express';
import { MAX_IMAGES, uploadImages } from '../../middlewares/upload';
import * as productController from './products.controller';
import * as adminProductController from './admin-products.controller';
import * as publicProductController from './public-products.controller';

// công khai: /products (không cần đăng nhập)
export const publicProductRoutes = Router();
publicProductRoutes.get('/', publicProductController.search);
publicProductRoutes.get('/:id', publicProductController.getDetail);

// công khai: /shops/:slug/products (gắn trong shop.route.ts, mergeParams để đọc được :slug)
export const shopProductRoutes = Router({ mergeParams: true });
shopProductRoutes.get('/', publicProductController.listByShop);
shopProductRoutes.get('/featured', publicProductController.listFeaturedByShop);

// seller (đã qua requireAuth + SELLER + requireActiveShop ở seller.route.ts)
export const sellerProductRoutes = Router();
sellerProductRoutes.post('/', uploadImages.array('images', MAX_IMAGES), productController.create);
sellerProductRoutes.get('/', productController.listOwn);
sellerProductRoutes.get('/:id', productController.getDetailProduct);
sellerProductRoutes.patch('/:id', uploadImages.array('images', MAX_IMAGES), productController.update);
sellerProductRoutes.patch('/:id/status', productController.setStatus);
sellerProductRoutes.patch('/:id/featured', productController.setFeatured);
sellerProductRoutes.delete('/:id', productController.remove);
sellerProductRoutes.post('/:id/skus', uploadImages.single('image'), productController.addSku);
sellerProductRoutes.patch('/:id/skus/:skuId', uploadImages.single('image'), productController.updateSku);

// admin (đã qua requireAuth + ADMIN ở admin.routes.ts)
export const adminProductRoutes = Router();
adminProductRoutes.get('/', adminProductController.list);
adminProductRoutes.get('/:id', adminProductController.getDetail);
adminProductRoutes.patch('/:id/ban', adminProductController.ban);
adminProductRoutes.patch('/:id/unban', adminProductController.unban);
