// Hoàn tiền qua API VNPay cho đơn con đã thanh toán mà bị hủy hoặc giao thất bại.
// - Người mua hủy → REQUESTED: admin xét lý do, duyệt thì gọi VNPay, từ chối thì không hoàn.
// - Người bán hủy, giao thất bại, hoặc tiền về sau khi đơn đã tự hủy → APPROVED: gọi VNPay ngay, không cần duyệt.
// - VNPay từ chối / lỗi mạng → FAILED: admin thử lại.
import { randomInt } from 'node:crypto';
import { prisma } from '../../lib/prisma';
import { requestRefund } from '../../lib/vnpay';
import { AppError } from '../../middlewares/errorHandler';
import { ENDED_STATUSES, subOrderTotal } from '../orders/orders.common';

/**
 * Gọi API hoàn tiền cho một đơn con đang APPROVED (vừa duyệt) hoặc FAILED (thử lại).
 * 1. Chuyển sang PROCESSING có điều kiện: hai admin bấm cùng lúc thì chỉ một lần gọi VNPay.
 * 2. Ghi một dòng vào bảng refunds rồi gọi VNPay (ngoài transaction, vì là gọi mạng có thể chậm).
 * 3. Ghi kết quả: REFUNDED hoặc FAILED. Mọi đơn con đều đã hủy / hoàn hàng và đã hoàn tiền → đơn tổng REFUNDED.
 */
export async function processRefund(id_sub_order: number, createdBy: string) {
  const { count } = await prisma.subOrder.updateMany({
    where: { id_sub_order, refund_status: { in: ['APPROVED', 'FAILED'] } },
    data: { refund_status: 'PROCESSING' },
  });
  if (count === 0) throw new AppError(409, 'REFUND_STATUS_CHANGED', 'Trạng thái hoàn tiền vừa thay đổi, vui lòng tải lại');

  const sub = await prisma.subOrder.findUniqueOrThrow({
    where: { id_sub_order },
    select: {
      id_order: true, sub_order_code: true, items_total: true, shipping_fee: true, shop_discount: true, platform_discount: true,
      order: {
        select: {
          payments: {
            where: { status: 'SUCCESS' },
            orderBy: { id_payment: 'asc' },
            take: 1,
            select: { id_payment: true, txn_ref: true, amount: true, vnp_transaction_no: true, vnp_create_date: true },
          },
        },
      },
    },
  });
  const payment = sub.order.payments[0];
  if (!payment?.vnp_transaction_no) {
    await prisma.subOrder.update({ where: { id_sub_order }, data: { refund_status: 'FAILED' } });
    throw new AppError(422, 'PAYMENT_NOT_FOUND', 'Không tìm thấy giao dịch thanh toán thành công để hoàn tiền');
  }

  const amount = subOrderTotal(sub); // số tiền người mua đã trả cho đơn con này
  const refund = await prisma.refund.create({
    data: {
      id_sub_order,
      id_payment: payment.id_payment,
      amount,
      transaction_type: amount.equals(payment.amount) ? '02' : '03', // cả giao dịch hay một phần
      request_id: `RF${Date.now()}${String(randomInt(1_000_000)).padStart(6, '0')}`,
      created_by: createdBy,
    },
  });

  const result = await requestRefund({
    requestId: refund.request_id,
    transactionType: refund.transaction_type as '02' | '03',
    txnRef: payment.txn_ref,
    amount: amount.toNumber(),
    transactionNo: payment.vnp_transaction_no,
    transactionDate: payment.vnp_create_date,
    createBy: createdBy,
    orderInfo: `Hoan tien don ${sub.sub_order_code}`,
  });

  await prisma.$transaction(async (tx) => {
    await tx.refund.update({
      where: { id_refund: refund.id_refund },
      data: {
        status: result.ok ? 'SUCCESS' : 'FAILED',
        response_code: result.responseCode,
        message: result.message.slice(0, 255),
        vnp_transaction_no: result.transactionNo,
        raw_response: result.raw === null ? undefined : (result.raw as object),
      },
    });
    await tx.subOrder.update({
      where: { id_sub_order },
      data: result.ok ? { refund_status: 'REFUNDED', refunded_at: new Date() } : { refund_status: 'FAILED' },
    });
    if (result.ok) {
      const notRefunded = await tx.subOrder.count({
        where: { id_order: sub.id_order, NOT: { status: { in: ENDED_STATUSES }, refund_status: 'REFUNDED' } },
      });
      if (notRefunded === 0) {
        await tx.order.updateMany({ where: { id_order: sub.id_order, payment_status: 'PAID' }, data: { payment_status: 'REFUNDED' } });
      }
    }
  });

  return { id_order: sub.id_order, refunded: result.ok, response_code: result.responseCode, message: result.message };
}

// Hoàn tiền tự động (người bán hủy, giao thất bại, tiền về sau khi đơn đã hủy). Lỗi chỉ ghi log: đơn ở FAILED, admin thử lại.
export async function processApprovedRefunds(where: { id_order?: number; id_sub_order?: number }) {
  const subs = await prisma.subOrder.findMany({ where: { ...where, refund_status: 'APPROVED' }, select: { id_sub_order: true } });
  for (const { id_sub_order } of subs) {
    try {
      const r = await processRefund(id_sub_order, 'system');
      if (!r.refunded) console.error(`Hoàn tiền đơn con ${id_sub_order} thất bại: ${r.message}`);
    } catch (err) {
      console.error(`Hoàn tiền đơn con ${id_sub_order} lỗi:`, (err as Error).message);
    }
  }
}

// ---------------- Admin ----------------

async function findForAdmin(id_sub_order: number) {
  const sub = await prisma.subOrder.findUnique({ where: { id_sub_order }, select: { id_order: true, refund_status: true } });
  if (!sub) throw new AppError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');
  return sub;
}

// Duyệt yêu cầu hoàn tiền của người mua rồi gọi VNPay ngay
export async function approve(id_sub_order: number, id_admin: number) {
  const sub = await findForAdmin(id_sub_order);
  if (sub.refund_status !== 'REQUESTED') {
    throw new AppError(422, 'REFUND_NOT_REQUESTED', 'Đơn này không có yêu cầu hoàn tiền chờ duyệt');
  }
  const { count } = await prisma.subOrder.updateMany({
    where: { id_sub_order, refund_status: 'REQUESTED' },
    data: { refund_status: 'APPROVED' },
  });
  if (count === 0) throw new AppError(409, 'REFUND_STATUS_CHANGED', 'Trạng thái hoàn tiền vừa thay đổi, vui lòng tải lại');
  return processRefund(id_sub_order, `admin:${id_admin}`);
}

// Từ chối yêu cầu hoàn tiền (bắt buộc lý do)
export async function reject(id_sub_order: number, reason: string) {
  const sub = await findForAdmin(id_sub_order);
  if (sub.refund_status !== 'REQUESTED') {
    throw new AppError(422, 'REFUND_NOT_REQUESTED', 'Đơn này không có yêu cầu hoàn tiền chờ duyệt');
  }
  const { count } = await prisma.subOrder.updateMany({
    where: { id_sub_order, refund_status: 'REQUESTED' },
    data: { refund_status: 'REJECTED', refund_reject_reason: reason },
  });
  if (count === 0) throw new AppError(409, 'REFUND_STATUS_CHANGED', 'Trạng thái hoàn tiền vừa thay đổi, vui lòng tải lại');
  return { id_order: sub.id_order };
}

// Gọi lại VNPay cho đơn hoàn tiền thất bại (hoặc đã duyệt mà chưa gọi được, vd server tắt giữa chừng)
export async function retry(id_sub_order: number, id_admin: number) {
  const sub = await findForAdmin(id_sub_order);
  if (sub.refund_status !== 'FAILED' && sub.refund_status !== 'APPROVED') {
    throw new AppError(422, 'REFUND_NOT_RETRYABLE', 'Chỉ thử lại được đơn hoàn tiền thất bại');
  }
  return processRefund(id_sub_order, `admin:${id_admin}`);
}
