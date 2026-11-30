import type { Request, Response } from 'express';
import { productIdParamSchema } from '../products.schema';
import { searchProductsQuerySchema, shopProductsQuerySchema, shopSlugParamSchema } from './public-products.schema';
import * as publicProductService from './public-products.service';

export async function search(req: Request, res: Response) {
  const query = searchProductsQuerySchema.parse(req.query);
  const { items, meta } = await publicProductService.search(query);
  res.json({ data: items, meta });
}

export async function getDetail(req: Request, res: Response) {
  const { id } = productIdParamSchema.parse(req.params);
  res.json({ data: await publicProductService.getDetail(id) });
}

export async function listByShop(req: Request, res: Response) {
  const { slug } = shopSlugParamSchema.parse(req.params);
  const query = shopProductsQuerySchema.parse(req.query);
  const { items, meta } = await publicProductService.listByShop(slug, query);
  res.json({ data: items, meta });
}

export async function listFeaturedByShop(req: Request, res: Response) {
  const { slug } = shopSlugParamSchema.parse(req.params);
  res.json({ data: await publicProductService.listFeaturedByShop(slug) });
}
