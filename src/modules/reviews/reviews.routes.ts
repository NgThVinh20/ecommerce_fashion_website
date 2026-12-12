import { Router } from 'express';
import { BUYER_ROLES, requireAuth, requireRole } from '../../middlewares/auth';
import { uploadImages } from '../../middlewares/upload';
import * as reviewController from './reviews.controller';
import { MAX_REVIEW_IMAGES } from './reviews.schema';

// /reviews: người mua (CUSTOMER, SELLER)
export const reviewRoutes = Router();
reviewRoutes.use(requireAuth, requireRole(...BUYER_ROLES));

reviewRoutes.post('/', uploadImages.array('images', MAX_REVIEW_IMAGES), reviewController.create);
reviewRoutes.get('/pending', reviewController.listPending); // chờ đánh giá
reviewRoutes.get('/me', reviewController.listMine);         // đánh giá của tôi
