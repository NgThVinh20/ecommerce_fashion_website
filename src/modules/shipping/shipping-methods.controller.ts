import type { Request, Response } from 'express';
import {
  createShippingMethodSchema, shippingMethodIdParamSchema, updateShippingMethodSchema,
} from './shipping-methods.schema';
import * as service from './shipping-methods.service';

// Công khai: phương thức đang bật (cho trang thanh toán)
export async function listActive(_req: Request, res: Response) {
  res.json({ data: await service.listActive() });
}

export async function listAll(_req: Request, res: Response) {
  res.json({ data: await service.listAll() });
}

export async function create(req: Request, res: Response) {
  res.status(201).json({ data: await service.create(createShippingMethodSchema.parse(req.body)) });
}

export async function update(req: Request, res: Response) {
  const { id } = shippingMethodIdParamSchema.parse(req.params);
  res.json({ data: await service.update(id, updateShippingMethodSchema.parse(req.body ?? {})) });
}

export async function remove(req: Request, res: Response) {
  const { id } = shippingMethodIdParamSchema.parse(req.params);
  await service.remove(id);
  res.status(204).end();
}
