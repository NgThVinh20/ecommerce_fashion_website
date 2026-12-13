import type { Request, Response } from 'express';
import { searchShopsQuerySchema, slugParamSchema } from './shops.schema';
import * as shopService from './shops.service';

export async function search(req: Request, res: Response) {
  const query = searchShopsQuerySchema.parse(req.query);
  const { items, meta } = await shopService.search(query);
  res.json({ data: items, meta });
}

export async function listProvinces(_req: Request, res: Response) {
  res.json({ data: await shopService.listProvinces() });
}

export async function getBySlug(req: Request, res: Response) {
  const { slug } = slugParamSchema.parse(req.params);
  res.json({ data: await shopService.getProfile(slug) });
}
