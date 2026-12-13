import type { Request, Response } from 'express';
import { statsQuerySchema } from './stats.schema';
import * as statsService from './stats.service';

export async function seller(req: Request, res: Response) {
  const query = statsQuerySchema.parse(req.query);
  res.json({ data: await statsService.sellerStats(req.shop!.id_shop, query) });
}

export async function admin(req: Request, res: Response) {
  const query = statsQuerySchema.parse(req.query);
  res.json({ data: await statsService.adminStats(query) });
}
