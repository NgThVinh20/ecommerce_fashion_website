import { Router } from 'express';
import { requireAuth, requireRole } from '../../../middlewares/auth';
import { uploadImages } from '../../../middlewares/upload';
import * as shopController from './seller-shops.controller';

// đăng ký mở shop: /shops (khách CUSTOMER)
export const shopApplicationRoutes = Router();
// Kèm ảnh CCCD: multipart với trường file "cccd_front" (mặt trước), "cccd_back" (mặt sau), mỗi trường 1 ảnh
const cccdImages = uploadImages.fields([{ name: 'cccd_front', maxCount: 1 }, { name: 'cccd_back', maxCount: 1 }]);
shopApplicationRoutes.post('/', requireAuth, requireRole('CUSTOMER'), cccdImages, shopController.register);
shopApplicationRoutes.get('/info', requireAuth, shopController.getInfo);
shopApplicationRoutes.patch('/info', requireAuth, requireRole('CUSTOMER'), cccdImages, shopController.updateApplication);

// seller: /seller/shop 
export const sellerShopRoutes = Router();
sellerShopRoutes.get('/', shopController.getSellerShop);
// Kèm ảnh: multipart với trường file "logo", "cover" (mỗi trường 1 ảnh)
sellerShopRoutes.patch(
  '/',
  uploadImages.fields([{ name: 'logo', maxCount: 1 }, { name: 'cover', maxCount: 1 }]),
  shopController.updateSellerShop,
);
sellerShopRoutes.patch('/pickup', shopController.updatePickup);
sellerShopRoutes.post('/bank/otp', shopController.sendBankOtp);
sellerShopRoutes.patch('/bank', shopController.updateBank);
