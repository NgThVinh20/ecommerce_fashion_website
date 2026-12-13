import type { Request, Response } from 'express';
import { listShopsQuerySchema, reasonSchema, shopIdParamSchema } from './admin-shops.schema';
import { identitySideSchema } from '../shop-identity.service';
import * as adminShopService from './admin-shops.service';

export async function list(req: Request, res: Response) {
  const query = listShopsQuerySchema.parse(req.query);
  const { items, meta } = await adminShopService.list(query);
  res.json({ data: items, meta });
}

export async function getDetail(req: Request, res: Response) {
  const { id } = shopIdParamSchema.parse(req.params);
  res.json({ data: await adminShopService.getDetail(id) });
}

// Số CCCD đầy đủ (đã giải mã). Không để trình duyệt hay proxy lưu lại.
export async function getIdentity(req: Request, res: Response) {
  const { id } = shopIdParamSchema.parse(req.params);
  res.set('Cache-Control', 'no-store');
  res.json({ data: await adminShopService.getIdentity(id, req.user!.sub) });
}

// Ảnh CCCD đã giải mã, trả thẳng nội dung ảnh (side = front | back)
export async function getIdentityImage(req: Request, res: Response) {
  const { id, side } = shopIdParamSchema.extend({ side: identitySideSchema }).parse(req.params);
  const { image, mime } = await adminShopService.getIdentityImage(id, side, req.user!.sub);
  res.set({ 'Content-Type': mime, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline' });
  res.send(image);
}

export async function approve(req: Request, res: Response) {
  const { id } = shopIdParamSchema.parse(req.params);
  res.json({ data: await adminShopService.approve(id) });
}

export async function reject(req: Request, res: Response) {
  const { id } = shopIdParamSchema.parse(req.params);
  const { reason } = reasonSchema.parse(req.body);
  res.json({ data: await adminShopService.reject(id, reason) });
}

export async function lock(req: Request, res: Response) {
  const { id } = shopIdParamSchema.parse(req.params);
  const { reason } = reasonSchema.parse(req.body);
  res.json({ data: await adminShopService.lock(id, reason) });
}

export async function unlock(req: Request, res: Response) {
  const { id } = shopIdParamSchema.parse(req.params);
  res.json({ data: await adminShopService.unlock(id) });
}
