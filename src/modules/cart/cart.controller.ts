import type { Request, Response } from 'express';
import { addCartItemSchema, cartItemIdParamSchema, updateCartItemSchema } from './cart.schema';
import * as cartService from './cart.service';

// req.user do requireAuth gắn; id_user luôn lấy từ token, không nhận từ client

export async function getCart(req: Request, res: Response) {
  res.json({ data: await cartService.getCart(req.user!.sub) });
}

export async function addItem(req: Request, res: Response) {
  const input = addCartItemSchema.parse(req.body);
  const { created, item } = await cartService.addItem(req.user!.sub, input);
  res.status(created ? 201 : 200).json({ data: item }); // 201: món mới, 200: cộng dồn vào món đã có
}

export async function updateItem(req: Request, res: Response) {
  const { id } = cartItemIdParamSchema.parse(req.params);
  const input = updateCartItemSchema.parse(req.body);
  res.json({ data: await cartService.updateItem(req.user!.sub, id, input) });
}

export async function removeItem(req: Request, res: Response) {
  const { id } = cartItemIdParamSchema.parse(req.params);
  await cartService.removeItem(req.user!.sub, id);
  res.status(204).end();
}

export async function clearCart(req: Request, res: Response) {
  await cartService.clearCart(req.user!.sub);
  res.status(204).end();
}
