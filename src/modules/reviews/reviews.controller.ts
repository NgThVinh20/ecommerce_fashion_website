import type { Request, Response } from 'express';
import { productIdParamSchema } from '../products/products.schema';
import { createReviewSchema, myReviewsQuerySchema, productReviewsQuerySchema } from './reviews.schema';
import * as reviewService from './reviews.service';

const filesOf = (req: Request) => (req.files as Express.Multer.File[] | undefined) ?? [];

// Người mua viết đánh giá (multipart: id_sub_order_item, rating, comment, images[] tối đa 5)
export async function create(req: Request, res: Response) {
  const input = createReviewSchema.parse(req.body);
  res.status(201).json({ data: await reviewService.create(req.user!.sub, input, filesOf(req)) });
}

export async function listPending(req: Request, res: Response) {
  const query = myReviewsQuerySchema.parse(req.query);
  const { items, meta } = await reviewService.listPending(req.user!.sub, query);
  res.json({ data: items, meta });
}

export async function listMine(req: Request, res: Response) {
  const query = myReviewsQuerySchema.parse(req.query);
  const { items, meta } = await reviewService.listMine(req.user!.sub, query);
  res.json({ data: items, meta });
}

// Công khai: đánh giá của sản phẩm (kèm tóm tắt điểm)
export async function listByProduct(req: Request, res: Response) {
  const { id } = productIdParamSchema.parse(req.params);
  const query = productReviewsQuerySchema.parse(req.query);
  const { items, meta, summary } = await reviewService.listByProduct(id, query);
  res.json({ data: items, meta, summary });
}
