import { Router } from 'express';
import * as categoryController from './categories.controller';


export const categoryRoutes = Router();
// cây danh mục sàn
categoryRoutes.get('/', categoryController.getTree);
