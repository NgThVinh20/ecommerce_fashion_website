import { Router } from 'express';
import * as adminCategoryController from './admin-categories.controller';

// admin: /admin/categories 
export const adminCategoryRoutes = Router();
adminCategoryRoutes.post('/', adminCategoryController.create);
adminCategoryRoutes.patch('/:id', adminCategoryController.update);
adminCategoryRoutes.delete('/:id', adminCategoryController.remove);
