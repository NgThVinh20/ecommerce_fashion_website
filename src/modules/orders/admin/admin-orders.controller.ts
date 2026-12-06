import type { Request, Response } from 'express';
import { listAllOrdersQuerySchema, orderIdParamSchema } from '../orders.schema';
import * as adminOrderService from './admin-orders.service';

export async function list(req: Request, res: Response) {
  const query = listAllOrdersQuerySchema.parse(req.query);
  const { items, meta } = await adminOrderService.list(query);
  res.json({ data: items, meta });
}

export async function getDetail(req: Request, res: Response) {
  const { id } = orderIdParamSchema.parse(req.params);
  res.json({ data: await adminOrderService.getDetail(id) });
}
