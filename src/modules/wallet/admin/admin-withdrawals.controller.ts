import type { Request, Response } from 'express';
import { adminListWithdrawalsQuerySchema, markPaidSchema, rejectWithdrawalSchema, withdrawalIdParamSchema } from '../wallet.schema';
import * as adminWithdrawalService from './admin-withdrawals.service';

export async function list(req: Request, res: Response) {
  const query = adminListWithdrawalsQuerySchema.parse(req.query);
  const { items, meta } = await adminWithdrawalService.list(query);
  res.json({ data: items, meta });
}

export async function getDetail(req: Request, res: Response) {
  const { id } = withdrawalIdParamSchema.parse(req.params);
  res.json({ data: await adminWithdrawalService.getDetail(id) });
}

export async function markPaid(req: Request, res: Response) {
  const { id } = withdrawalIdParamSchema.parse(req.params);
  const { transfer_ref } = markPaidSchema.parse(req.body);
  res.json({ data: await adminWithdrawalService.markPaid(id, req.user!.sub, transfer_ref) });
}

export async function reject(req: Request, res: Response) {
  const { id } = withdrawalIdParamSchema.parse(req.params);
  const { reason } = rejectWithdrawalSchema.parse(req.body);
  res.json({ data: await adminWithdrawalService.reject(id, req.user!.sub, reason) });
}
