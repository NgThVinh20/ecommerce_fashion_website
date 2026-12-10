import { Router } from 'express';
import * as walletController from './shop-wallet.controller';

// người bán (đã qua requireAuth + SELLER + requireActiveShop ở seller.route.ts)

// /seller/wallet: số dư, lịch sử bút toán
export const sellerWalletRoutes = Router();
sellerWalletRoutes.get('/', walletController.getWallet);
sellerWalletRoutes.get('/transactions', walletController.listTransactions);

// /seller/withdrawals: lệnh rút tiền
export const sellerWithdrawalRoutes = Router();
sellerWithdrawalRoutes.get('/', walletController.listWithdrawals);
sellerWithdrawalRoutes.post('/', walletController.createWithdrawal);
sellerWithdrawalRoutes.get('/:id', walletController.getWithdrawal);
sellerWithdrawalRoutes.patch('/:id/cancel', walletController.cancelWithdrawal);
