import { Router } from 'express';
import * as adminReviewController from './admin-reviews.controller';

// admin: /admin/reviews (đã qua requireAuth + ADMIN ở admin.routes.ts)
export const adminReviewRoutes = Router();
adminReviewRoutes.get('/', adminReviewController.list);
adminReviewRoutes.patch('/:id/hide', adminReviewController.hide);
adminReviewRoutes.patch('/:id/unhide', adminReviewController.unhide);
