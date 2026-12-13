import type { Request, Response } from 'express';
import {
  buyerCancelSchema, createOrderSchema, listMyOrdersQuerySchema, orderIdParamSchema, previewOrderSchema,
} from './orders.schema';
import * as orderService from './orders.service';
import { readIdempotencyKey, runIdempotent } from '../../lib/idempotency';

// req.user do requireAuth gắn; id_user luôn lấy từ token, không nhận từ client

export async function preview(req: Request, res: Response) {
  const { cart_item_ids, voucher_codes, id_shipping_method } = previewOrderSchema.parse(req.body);
  res.json({ data: await orderService.preview(req.user!.sub, cart_item_ids, voucher_codes, id_shipping_method) });
}

// Đặt hàng (Bước 7 sẽ thêm Idempotency-Key)
export async function create(req: Request, res: Response) {
  const key = readIdempotencyKey(req);
  const input = createOrderSchema.parse(req.body);
  const id_user = req.user!.sub;

  const { replayed, result: id_order } = await runIdempotent(`order:${id_user}`, key, input, () =>
    orderService.createOrder(id_user, input));

  if (replayed) res.set('Idempotent-Replayed', 'true');
  res.status(201).json({ data: await orderService.getMine(id_user, id_order) });
}

export async function getMine(req: Request, res: Response) {
  const { id } = orderIdParamSchema.parse(req.params);
  res.json({ data: await orderService.getMine(req.user!.sub, id) });
}

export async function listMine(req: Request, res: Response) {
  const query = listMyOrdersQuerySchema.parse(req.query);
  const { items, meta } = await orderService.listMine(req.user!.sub, query);
  res.json({ data: items, meta });
}

export async function complete(req: Request, res: Response) {
  const { id } = orderIdParamSchema.parse(req.params);
  res.json({ data: await orderService.completeByBuyer(req.user!.sub, id) });
}

export async function cancel(req: Request, res: Response) {
  const { id } = orderIdParamSchema.parse(req.params);
  const { reason } = buyerCancelSchema.parse(req.body ?? {});
  res.json({ data: await orderService.cancelByBuyer(req.user!.sub, id, reason) });
}
