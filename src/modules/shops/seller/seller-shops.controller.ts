import type { Request, Response } from 'express';
import { AppError } from '../../../middlewares/errorHandler';
import {
  registerShopSchema, updateApplicationSchema, updateBankSchema, updatePickupSchema, updateShopSchema,
} from './seller-shops.schema';
import * as shopService from './seller-shops.service';

// Ảnh CCCD gửi kèm dạng multipart (trường "cccd_front", "cccd_back")
function cccdFiles(req: Request) {
  const files = (req.files as Record<string, Express.Multer.File[]> | undefined) ?? {};
  return { front: files.cccd_front?.[0], back: files.cccd_back?.[0] };
}

export async function register(req: Request, res: Response) {
  const input = registerShopSchema.parse(req.body);
  const { front, back } = cccdFiles(req);
  if (!front || !back) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Cần ảnh hai mặt CCCD (trường cccd_front và cccd_back)');
  }
  res.status(201).json({ data: await shopService.register(req.user!.sub, input, { front, back }) });
}

export async function getInfo(req: Request, res: Response) {
  res.json({ data: await shopService.getInfo(req.user!.sub) });
}

export async function getSellerShop(req: Request, res: Response) {
  res.json({ data: req.shop });
}

export async function updateSellerShop(req: Request, res: Response) {
  const input = updateShopSchema.parse(req.body ?? {});
  const files = (req.files as Record<string, Express.Multer.File[]> | undefined) ?? {};
  const images = { logo: files.logo?.[0], cover: files.cover?.[0] };
  if (Object.keys(input).length === 0 && !images.logo && !images.cover) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Cần ít nhất một trường hoặc một ảnh để cập nhật');
  }
  res.json({ data: await shopService.update(req.shop!, input, images) });
}

// Địa chỉ lấy hàng của shop (vận chuyển)
export async function updatePickup(req: Request, res: Response) {
  res.json({ data: await shopService.updatePickup(req.shop!, updatePickupSchema.parse(req.body)) });
}

// Gửi mã OTP về email để đổi tài khoản ngân hàng
export async function sendBankOtp(req: Request, res: Response) {
  res.json({ data: await shopService.sendBankOtp(req.shop!, req.user!.sub) });
}

// Đổi tài khoản ngân hàng (cần mật khẩu + OTP)
export async function updateBank(req: Request, res: Response) {
  const input = updateBankSchema.parse(req.body);
  res.json({ data: await shopService.updateBank(req.shop!, req.user!.sub, input) });
}

// Sửa hồ sơ đăng ký khi chờ duyệt / bị từ chối (bị từ chối thì tự gửi lại)
export async function updateApplication(req: Request, res: Response) {
  const input = updateApplicationSchema.parse(req.body ?? {});
  const images = cccdFiles(req);
  if (Object.keys(input).length === 0 && !images.front && !images.back) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Cần ít nhất một trường hoặc một ảnh CCCD để cập nhật');
  }
  res.json({ data: await shopService.updateApplication(req.user!.sub, input, images) });
}
