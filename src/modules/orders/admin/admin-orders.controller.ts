import type { Request, Response } from 'express';
import { cancelReasonSchema, listAllOrdersQuerySchema, orderIdParamSchema } from '../orders.schema';
import * as refundService from '../../payments/refunds.service';
import * as adminOrderService from './admin-orders.service';

export async function list(req: Request, res: Response) {
  const query = listAllOrdersQuerySchema.parse(req.query);
  const { items, meta } = await adminOrderService.list(query);
  res.json({ data: items, meta });
}

export async function getDetail(req: Request, res: Response) {
  const { id } = orderIdParamSchema.parse(req.params);
  res.json({ data: await adminOrderService.getDetail(id) });
}

// Hoàn tiền: trả về chi tiết đơn tổng kèm kết quả lần gọi VNPay (nếu có)

export async function approveRefund(req: Request, res: Response) {
  const { id } = orderIdParamSchema.parse(req.params);
  const result = await refundService.approve(id, req.user!.sub);
  res.json({ data: await adminOrderService.getDetail(result.id_order), refund: result });
}

export async function rejectRefund(req: Request, res: Response) {
  const { id } = orderIdParamSchema.parse(req.params);
  const { reason } = cancelReasonSchema.parse(req.body ?? {});
  const result = await refundService.reject(id, reason);
  res.json({ data: await adminOrderService.getDetail(result.id_order) });
}

export async function retryRefund(req: Request, res: Response) {
  const { id } = orderIdParamSchema.parse(req.params);
  const result = await refundService.retry(id, req.user!.sub);
  res.json({ data: await adminOrderService.getDetail(result.id_order), refund: result });
}
