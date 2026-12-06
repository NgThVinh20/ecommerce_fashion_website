// Thanh toán VNPay: tạo link thanh toán, nhận kết quả từ VNPay (IPN), trang kết quả (Return URL).
// Chỉ IPN (máy chủ VNPay gọi, có chữ ký) mới được cập nhật đơn. Return URL đi qua trình duyệt nên chỉ để hiển thị.
import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { buildPaymentUrl, formatVnpDate, parseVnpDate, responseMessage, verifyReturn } from '../../lib/vnpay';
import { AppError } from '../../middlewares/errorHandler';
import { markRefundIfPaid } from '../orders/orders.common';
import { processApprovedRefunds } from './refunds.service';

const MAX_ATTEMPTS = 10; // số lần thử thanh toán tối đa cho một đơn

// ---------------- Tạo link thanh toán ----------------

// POST /orders/:id/payments/vnpay: mỗi lần bấm "Thanh toán" tạo một bản ghi payment và một link mới
export async function createVnpayUrl(id_user: number, id_order: number, ipAddr: string) {
  const order = await prisma.order.findFirst({
    where: { id_order, id_user },
    select: {
      order_code: true, payment_method: true, payment_status: true, payment_expires_at: true, grand_total: true,
      _count: { select: { payments: true } },
      sub_orders: { where: { status: 'PENDING_PAYMENT' }, select: { id_sub_order: true } },
    },
  });
  if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');
  if (order.payment_method !== 'VNPAY') {
    throw new AppError(422, 'PAYMENT_METHOD_MISMATCH', 'Đơn này thanh toán khi nhận hàng');
  }
  if (order.payment_status !== 'UNPAID') throw new AppError(422, 'ORDER_ALREADY_PAID', 'Đơn hàng đã được thanh toán');

  const now = new Date();
  if (!order.payment_expires_at || order.payment_expires_at <= now || order.sub_orders.length === 0) {
    throw new AppError(422, 'ORDER_PAYMENT_EXPIRED', 'Đơn hàng đã hết hạn thanh toán hoặc đã bị hủy');
  }
  if (order._count.payments >= MAX_ATTEMPTS) {
    throw new AppError(422, 'PAYMENT_ATTEMPTS_EXCEEDED', `Đã thử thanh toán quá ${MAX_ATTEMPTS} lần`);
  }

  // Mã giao dịch: mã đơn + P + số lần thử, vd DH261206A7K2QXP1 (chỉ chữ và số theo yêu cầu VNPay)
  const txn_ref = `${order.order_code}P${order._count.payments + 1}`;
  const amount = order.grand_total; // số tiền tính ở server, không nhận từ client

  const payment_url = buildPaymentUrl({
    txnRef: txn_ref,
    amount: amount.toNumber(),
    orderInfo: `Thanh toan don hang ${order.order_code}`,
    ipAddr,
    createDate: now,
    expireDate: order.payment_expires_at, // hết hạn cùng lúc với đơn: không trả được tiền cho đơn đã tự hủy
  });

  // Lưu lại vnp_CreateDate đã gửi: API hoàn tiền của VNPay yêu cầu đúng giá trị này
  await prisma.payment.create({ data: { id_order, provider: 'VNPAY', txn_ref, amount, vnp_create_date: formatVnpDate(now) } });
  return { id_order, txn_ref, amount, expires_at: order.payment_expires_at, payment_url };
}

// ---------------- IPN: VNPay báo kết quả ----------------

type IpnResponse = { RspCode: string; Message: string };

/**
 * GET /payments/vnpay/ipn. Trả về đúng định dạng VNPay yêu cầu:
 * 97 sai chữ ký, 01 không tìm thấy giao dịch, 04 sai số tiền, 02 đã xử lý rồi, 00 đã ghi nhận.
 * VNPay có thể gọi IPN nhiều lần cho cùng một giao dịch: lần sau trả 02, không xử lý lại.
 */
export async function handleIpn(query: Record<string, unknown>): Promise<IpnResponse> {
  const params = verifyReturn(query);
  if (!params) return { RspCode: '97', Message: 'Invalid signature' };

  const payment = await prisma.payment.findUnique({
    where: { txn_ref: params.vnp_TxnRef ?? '' },
    select: { id_payment: true, id_order: true, amount: true, status: true },
  });
  if (!payment) return { RspCode: '01', Message: 'Order not found' };
  if (params.vnp_Amount !== payment.amount.mul(100).toFixed(0)) return { RspCode: '04', Message: 'Invalid amount' };
  if (payment.status !== 'PENDING') return { RspCode: '02', Message: 'Order already confirmed' };

  const success = params.vnp_ResponseCode === '00' && params.vnp_TransactionStatus === '00';

  const applied = await prisma.$transaction(async (tx) => {
    // Có điều kiện: hai IPN đến cùng lúc thì chỉ một cái được ghi
    const { count } = await tx.payment.updateMany({
      where: { id_payment: payment.id_payment, status: 'PENDING' },
      data: {
        status: success ? 'SUCCESS' : 'FAILED',
        vnp_transaction_no: params.vnp_TransactionNo ?? null,
        bank_code: params.vnp_BankCode ?? null,
        response_code: params.vnp_ResponseCode ?? null,
        pay_date: parseVnpDate(params.vnp_PayDate),
        raw_ipn: params,
      },
    });
    if (count === 0) return false;
    if (success) await applySuccessfulPayment(tx, payment.id_order);
    return true;
  });

  if (!applied) return { RspCode: '02', Message: 'Order already confirmed' };

  // Tiền về sau khi đơn con đã bị hủy: tự gọi API hoàn tiền. Không chờ, để trả lời VNPay ngay.
  if (success) void processApprovedRefunds({ id_order: payment.id_order });
  return { RspCode: '00', Message: 'Confirm Success' };
}

// Tiền đã về: đơn tổng → PAID; đơn con chờ thanh toán → chờ người bán xác nhận;
// đơn con đã bị hủy trước khi tiền về (quá hạn thanh toán) → tự duyệt hoàn tiền (lỗi không phải của người mua).
async function applySuccessfulPayment(tx: Prisma.TransactionClient, id_order: number) {
  const paid = await tx.order.updateMany({
    where: { id_order, payment_status: 'UNPAID' },
    data: { payment_status: 'PAID', paid_at: new Date() },
  });
  if (paid.count === 0) {
    // Đơn đã được trả bằng một lần thử khác: khoản này là trả trùng, admin hoàn thủ công
    console.warn(`Đơn ${id_order} nhận thêm một khoản thanh toán trùng, cần hoàn tiền thủ công`);
    return;
  }

  await tx.subOrder.updateMany({ where: { id_order, status: 'PENDING_PAYMENT' }, data: { status: 'PENDING' } });

  const cancelled = await tx.subOrder.findMany({ where: { id_order, status: 'CANCELLED' }, select: { id_sub_order: true } });
  if (cancelled.length > 0) await markRefundIfPaid(tx, cancelled.map((s) => s.id_sub_order), 'APPROVED');
}

// ---------------- Return URL: trình duyệt quay về ----------------

// GET /payments/vnpay/return: chỉ kiểm chữ ký và báo kết quả để hiển thị, KHÔNG cập nhật đơn.
// payment_status có thể vẫn UNPAID nếu IPN chưa tới: frontend hiện "đang xác nhận" rồi hỏi lại GET /orders/:id.
export async function handleReturn(query: Record<string, unknown>) {
  const params = verifyReturn(query);
  if (!params) throw new AppError(400, 'INVALID_SIGNATURE', 'Dữ liệu trả về không hợp lệ');

  const payment = await prisma.payment.findUnique({
    where: { txn_ref: params.vnp_TxnRef ?? '' },
    select: { id_order: true, order: { select: { order_code: true, payment_status: true } } },
  });
  return {
    success: params.vnp_ResponseCode === '00' && params.vnp_TransactionStatus === '00',
    message: responseMessage(params.vnp_ResponseCode),
    response_code: params.vnp_ResponseCode ?? null,
    txn_ref: params.vnp_TxnRef ?? null,
    id_order: payment?.id_order ?? null,
    order_code: payment?.order.order_code ?? null,
    payment_status: payment?.order.payment_status ?? null,
  };
}
