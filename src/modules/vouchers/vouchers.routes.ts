import { Router } from 'express';
import { optionalAuth } from '../../middlewares/auth';
import * as voucherController from './vouchers.controller';

function manageRoutes(handlers: ReturnType<typeof voucherController.manageHandlers>) {
  const router = Router();
  router.get('/', handlers.list);
  router.post('/', handlers.create);
  router.get('/:id', handlers.getDetail);
  router.patch('/:id', handlers.update);
  router.patch('/:id/end', handlers.end);   // kết thúc sớm
  router.delete('/:id', handlers.remove);   // chỉ voucher chưa bắt đầu
  return router;
}

// /seller/vouchers: voucher của shop mình (đã qua requireAuth + SELLER + requireActiveShop ở seller.route.ts)
export const sellerVoucherRoutes = manageRoutes(voucherController.manageHandlers(voucherController.shopOwner));

// /admin/vouchers: voucher sàn (đã qua requireAuth + ADMIN ở admin.routes.ts)
export const adminVoucherRoutes = manageRoutes(voucherController.manageHandlers(voucherController.platformOwner));

// /vouchers: voucher sàn đang diễn ra, ai cũng xem được (đăng nhập thì bỏ mã mình đã dùng)
export const publicVoucherRoutes = Router();
publicVoucherRoutes.get('/', optionalAuth, voucherController.listPlatform);

// công khai GET /shops/:slug/vouchers: gắn trong shops.routes.ts
