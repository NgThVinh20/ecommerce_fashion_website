import type { Request, Response } from 'express';
import { orderIdParamSchema } from '../orders/orders.schema';
import * as paymentService from './payments.service';

// IP người mua (VNPay yêu cầu vnp_IpAddr); bỏ tiền tố IPv6 của địa chỉ IPv4
const clientIp = (req: Request) => (req.ip ?? '127.0.0.1').replace(/^::ffff:/, '');

// POST /orders/:id/payments/vnpay (người mua)
export async function createVnpayUrl(req: Request, res: Response) {
  const { id } = orderIdParamSchema.parse(req.params);
  res.status(201).json({ data: await paymentService.createVnpayUrl(req.user!.sub, id, clientIp(req)) });
}

// GET /payments/vnpay/ipn (máy chủ VNPay gọi). Luôn trả HTTP 200 với { RspCode, Message } theo chuẩn VNPay.
export async function vnpayIpn(req: Request, res: Response) {
  try {
    res.json(await paymentService.handleIpn(req.query));
  } catch (err) {
    console.error('Xử lý IPN VNPay lỗi:', (err as Error).message);
    res.json({ RspCode: '99', Message: 'Unknown error' });
  }
}

// GET /payments/vnpay/return (trình duyệt người mua quay về)
export async function vnpayReturn(req: Request, res: Response) {
  res.json({ data: await paymentService.handleReturn(req.query) });
}
