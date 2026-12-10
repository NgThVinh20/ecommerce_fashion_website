import type { Request, Response } from 'express';
import { shippingWebhookSchema } from './shipping.schema';
import * as shippingService from './shipping.service';

// POST /shipping/webhook (đơn vị vận chuyển gọi). Chữ ký trong header X-Signature.
export async function webhook(req: Request, res: Response) {
  const event = shippingWebhookSchema.parse(req.body);
  res.json({ data: await shippingService.handleWebhook(event, req.get('x-signature')) });
}
