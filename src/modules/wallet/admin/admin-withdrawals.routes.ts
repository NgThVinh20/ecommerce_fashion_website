import { Router } from 'express';
import * as adminWithdrawalController from './admin-withdrawals.controller';

// /admin/withdrawals (đã qua requireAuth + ADMIN ở admin.routes.ts)
export const adminWithdrawalRoutes = Router();
adminWithdrawalRoutes.get('/', adminWithdrawalController.list);
adminWithdrawalRoutes.get('/:id', adminWithdrawalController.getDetail);
adminWithdrawalRoutes.patch('/:id/paid', adminWithdrawalController.markPaid);     // đã chuyển khoản
adminWithdrawalRoutes.patch('/:id/reject', adminWithdrawalController.reject);
