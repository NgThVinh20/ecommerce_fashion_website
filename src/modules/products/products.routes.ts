import { Router } from 'express';
import * as productController from './products.controller';
import * as reviewController from '../reviews/reviews.controller';

// toàn sàn
export const publicProductRoutes = Router();
publicProductRoutes.get('/', productController.search);
publicProductRoutes.get('/:id', productController.getDetail);
publicProductRoutes.get('/:id/reviews', reviewController.listByProduct); // đánh giá của sản phẩm

//theo shop
export const shopProductRoutes = Router({ mergeParams: true });
shopProductRoutes.get('/', productController.listByShop);
shopProductRoutes.get('/featured', productController.listFeaturedByShop);
