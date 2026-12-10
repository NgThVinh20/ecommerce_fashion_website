import type { Request, Response } from 'express';
import { cancelReasonSchema, listShopOrdersQuerySchema, orderIdParamSchema } from '../orders.schema';
import * as shopOrderService from './shop-orders.service';

// req.shop do requireActiveShop gắn (shop của người bán đang đăng nhập)

export async function list(req: Request, res: Response) {
  const query = listShopOrdersQuerySchema.parse(req.query);
  const { items, meta } = await shopOrderService.list(req.shop!, query);
  res.json({ data: items, meta });
}

export async function getDetail(req: Request, res: Response) {
  const { id } = orderIdParamSchema.parse(req.params);
  res.json({ data: await shopOrderService.getDetail(req.shop!, id) });
}

export async function confirm(req: Request, res: Response) {
  const { id } = orderIdParamSchema.parse(req.params);
  res.json({ data: await shopOrderService.confirm(req.shop!, id) });
}

export async function ship(req: Request, res: Response) {
  const { id } = orderIdParamSchema.parse(req.params);
  res.json({ data: await shopOrderService.ship(req.shop!, id) });
}

export async function cancel(req: Request, res: Response) {
  const { id } = orderIdParamSchema.parse(req.params);
  const { reason } = cancelReasonSchema.parse(req.body ?? {});
  res.json({ data: await shopOrderService.cancel(req.shop!, id, reason) });
}
