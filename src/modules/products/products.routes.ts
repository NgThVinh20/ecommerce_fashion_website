import { Router } from 'express';
import * as productController from './products.controller';

// toàn sàn
export const publicProductRoutes = Router();
publicProductRoutes.get('/', productController.search);
publicProductRoutes.get('/:id', productController.getDetail);

//theo shop
export const shopProductRoutes = Router({ mergeParams: true });
shopProductRoutes.get('/', productController.listByShop);
shopProductRoutes.get('/featured', productController.listFeaturedByShop);
