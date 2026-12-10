import type { Request, Response } from 'express';
import { readIdempotencyKey, runIdempotent } from '../../../lib/idempotency';
import {
  createWithdrawalSchema, listTransactionsQuerySchema, listWithdrawalsQuerySchema, withdrawalIdParamSchema,
} from '../wallet.schema';
import * as walletService from './shop-wallet.service';

// req.shop do requireActiveShop gắn (shop của người bán đang đăng nhập)

export async function getWallet(req: Request, res: Response) {
  res.json({ data: await walletService.getWallet(req.shop!) });
}

export async function listTransactions(req: Request, res: Response) {
  const query = listTransactionsQuerySchema.parse(req.query);
  const { items, meta } = await walletService.listTransactions(req.shop!, query);
  res.json({ data: items, meta });
}

// Bắt buộc Idempotency-Key: bấm "Rút tiền" hai lần (mạng chậm) chỉ tạo một lệnh
export async function createWithdrawal(req: Request, res: Response) {
  const key = readIdempotencyKey(req);
  const { amount } = createWithdrawalSchema.parse(req.body);
  const shop = req.shop!;
  const { replayed, result } = await runIdempotent(`withdrawal:${shop.id_shop}`, key, { amount }, async () =>
    (await walletService.createWithdrawal(shop, amount)).id_withdrawal);
  if (replayed) res.set('Idempotent-Replayed', 'true');
  res.status(201).json({ data: await walletService.getWithdrawal(shop, result) });
}

export async function listWithdrawals(req: Request, res: Response) {
  const query = listWithdrawalsQuerySchema.parse(req.query);
  const { items, meta } = await walletService.listWithdrawals(req.shop!, query);
  res.json({ data: items, meta });
}

export async function getWithdrawal(req: Request, res: Response) {
  const { id } = withdrawalIdParamSchema.parse(req.params);
  res.json({ data: await walletService.getWithdrawal(req.shop!, id) });
}

export async function cancelWithdrawal(req: Request, res: Response) {
  const { id } = withdrawalIdParamSchema.parse(req.params);
  res.json({ data: await walletService.cancelWithdrawal(req.shop!, id) });
}
