import type { Request, Response } from 'express';
import { shopSlugParamSchema } from '../../products/products.schema';
import {
  createShopCategorySchema, productIdsSchema, reorderShopCategoriesSchema, shopCategoryIdParamSchema,
  updateShopCategorySchema,
} from './shop-categories.schema';
import * as shopCategoryService from './shop-categories.service';

// ---------------- Người bán (req.shop do requireActiveShop gắn) ----------------

export async function listOwn(req: Request, res: Response) {
  res.json({ data: await shopCategoryService.listOwn(req.shop!) });
}

export async function create(req: Request, res: Response) {
  const input = createShopCategorySchema.parse(req.body);
  res.status(201).json({ data: await shopCategoryService.create(req.shop!, input) });
}

export async function update(req: Request, res: Response) {
  const { id } = shopCategoryIdParamSchema.parse(req.params);
  const input = updateShopCategorySchema.parse(req.body);
  res.json({ data: await shopCategoryService.update(req.shop!, id, input) });
}

export async function remove(req: Request, res: Response) {
  const { id } = shopCategoryIdParamSchema.parse(req.params);
  await shopCategoryService.remove(req.shop!, id);
  res.status(204).end();
}

export async function reorder(req: Request, res: Response) {
  const { ids } = reorderShopCategoriesSchema.parse(req.body);
  res.json({ data: await shopCategoryService.reorder(req.shop!, ids) });
}

export async function listProducts(req: Request, res: Response) {
  const { id } = shopCategoryIdParamSchema.parse(req.params);
  res.json({ data: await shopCategoryService.listProducts(req.shop!, id) });
}

export async function addProducts(req: Request, res: Response) {
  const { id } = shopCategoryIdParamSchema.parse(req.params);
  const { product_ids } = productIdsSchema.parse(req.body);
  res.json({ data: await shopCategoryService.addProducts(req.shop!, id, product_ids) });
}

export async function removeProducts(req: Request, res: Response) {
  const { id } = shopCategoryIdParamSchema.parse(req.params);
  const { product_ids } = productIdsSchema.parse(req.body);
  res.json({ data: await shopCategoryService.removeProducts(req.shop!, id, product_ids) });
}

// ---------------- Công khai ----------------

export async function listPublic(req: Request, res: Response) {
  const { slug } = shopSlugParamSchema.parse(req.params);
  res.json({ data: await shopCategoryService.listPublic(slug) });
}
