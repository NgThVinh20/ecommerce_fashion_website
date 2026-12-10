import { Router } from 'express';
import * as adminOrderController from './admin-orders.controller';

// admin: /admin/orders (đã qua requireAuth + ADMIN ở admin.routes.ts)
export const adminOrderRoutes = Router();
adminOrderRoutes.get('/', adminOrderController.list);
adminOrderRoutes.get('/:id', adminOrderController.getDetail);
// Hoàn tiền đơn con (id đơn con): duyệt và gọi VNPay, từ chối (bắt buộc lý do), thử lại khi VNPay lỗi
adminOrderRoutes.patch('/sub-orders/:id/refund/approve', adminOrderController.approveRefund);
adminOrderRoutes.patch('/sub-orders/:id/refund/reject', adminOrderController.rejectRefund);
adminOrderRoutes.patch('/sub-orders/:id/refund/retry', adminOrderController.retryRefund);
