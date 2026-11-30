import { Router } from 'express';
import * as shopCategoryController from './shop-categories.controller';

// seller: /seller/shop-categories (đã qua requireAuth + SELLER + requireActiveShop ở seller.route.ts)
export const sellerShopCategoryRoutes = Router();
sellerShopCategoryRoutes.get('/', shopCategoryController.listOwn);
sellerShopCategoryRoutes.post('/', shopCategoryController.create);
sellerShopCategoryRoutes.patch('/reorder', shopCategoryController.reorder); // đặt trước '/:id'
sellerShopCategoryRoutes.patch('/:id', shopCategoryController.update);
sellerShopCategoryRoutes.delete('/:id', shopCategoryController.remove);
sellerShopCategoryRoutes.get('/:id/products', shopCategoryController.listProducts);
sellerShopCategoryRoutes.post('/:id/products', shopCategoryController.addProducts);
sellerShopCategoryRoutes.delete('/:id/products', shopCategoryController.removeProducts);

// công khai GET /shops/:slug/categories: gắn trong shop.route.ts
