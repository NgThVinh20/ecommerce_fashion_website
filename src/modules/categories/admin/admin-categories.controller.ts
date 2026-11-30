import type { Request, Response } from 'express';

import * as adminCategoryService from './admin-categories.service';
import { createCategorySchema, idParamSchema, updateCategorySchema } from '../categories.schema';

export async function create(req: Request, res: Response) {
  const input = createCategorySchema.parse(req.body);
  res.status(201).json({ data: await adminCategoryService.create(input) });
}

export async function update(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const input = updateCategorySchema.parse(req.body);
  res.json({ data: await adminCategoryService.update(id, input) });
}

export async function remove(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  await adminCategoryService.remove(id);
  res.status(204).end();
}
