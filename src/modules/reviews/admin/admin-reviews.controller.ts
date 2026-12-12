import type { Request, Response } from 'express';
import { adminListReviewsQuerySchema, hideReviewSchema, reviewIdParamSchema } from '../reviews.schema';
import * as adminReviewService from './admin-reviews.service';

export async function list(req: Request, res: Response) {
  const query = adminListReviewsQuerySchema.parse(req.query);
  const { items, meta } = await adminReviewService.list(query);
  res.json({ data: items, meta });
}

export async function hide(req: Request, res: Response) {
  const { id } = reviewIdParamSchema.parse(req.params);
  const { reason } = hideReviewSchema.parse(req.body);
  res.json({ data: await adminReviewService.hide(id, reason) });
}

export async function unhide(req: Request, res: Response) {
  const { id } = reviewIdParamSchema.parse(req.params);
  res.json({ data: await adminReviewService.unhide(id) });
}
