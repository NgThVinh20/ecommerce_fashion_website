import { Router } from 'express';
import * as controller from './shipping-methods.controller';

// /admin/shipping-methods (quyền ADMIN kiểm tra ở admin.routes.ts)
export const adminShippingMethodRoutes = Router();
adminShippingMethodRoutes.get('/', controller.listAll);
adminShippingMethodRoutes.post('/', controller.create);
adminShippingMethodRoutes.patch('/:id', controller.update);
adminShippingMethodRoutes.delete('/:id', controller.remove);
