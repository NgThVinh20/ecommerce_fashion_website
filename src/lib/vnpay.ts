// VNPay (chuẩn vnp_Version 2.1.0): tạo URL thanh toán có chữ ký và kiểm tra chữ ký VNPay gửi về.
// Chữ ký: sắp xếp tham số vnp_* theo tên, nối thành chuỗi key=value&..., băm HMAC-SHA512 bằng vnp_HashSecret.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env';
import { AppError } from '../middlewares/errorHandler';

type Params = Record<string, string>;

// Mã hóa giống code mẫu của VNPay: encodeURIComponent, dấu cách thành dấu +
const encode = (value: string) => encodeURIComponent(value).replace(/%20/g, '+');

// Chuỗi đem đi ký: tham số sắp xếp theo tên, đã mã hóa
function signData(params: Params) {
  return Object.keys(params)
    .sort()
    .map((key) => `${encode(key)}=${encode(params[key])}`)
    .join('&');
}

function hmac(secret: string, data: string) {
  return createHmac('sha512', secret).update(Buffer.from(data, 'utf-8')).digest('hex');
}

function getConfig() {
  if (!env.VNP_TMN_CODE || !env.VNP_HASH_SECRET) {
    throw new AppError(503, 'PAYMENT_NOT_CONFIGURED', 'Chưa cấu hình cổng thanh toán VNPay');
  }
  return { tmnCode: env.VNP_TMN_CODE, secret: env.VNP_HASH_SECRET };
}

// Thời gian theo giờ Việt Nam (GMT+7), dạng yyyyMMddHHmmss
export function formatVnpDate(date: Date) {
  return new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString().replace(/[-:T]/g, '').slice(0, 14);
}

// Ngược lại: yyyyMMddHHmmss (GMT+7) → Date
export function parseVnpDate(value: string | undefined) {
  if (!value || !/^\d{14}$/.test(value)) return null;
  const iso = `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}T${value.slice(8, 10)}:${value.slice(10, 12)}:${value.slice(12, 14)}+07:00`;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

type PaymentUrlInput = {
  txnRef: string;
  amount: number;      // đồng
  orderInfo: string;   // không dấu
  ipAddr: string;
  createDate: Date;
  expireDate: Date;
};

// Tạo URL chuyển người mua sang trang thanh toán của VNPay
export function buildPaymentUrl(input: PaymentUrlInput) {
  const { tmnCode, secret } = getConfig();
  const params: Params = {
    vnp_Version: '2.1.0',
    vnp_Command: 'pay',
    vnp_TmnCode: tmnCode,
    vnp_Amount: String(input.amount * 100), // VNPay tính theo đơn vị 1/100 đồng
    vnp_CurrCode: 'VND',
    vnp_TxnRef: input.txnRef,
    vnp_OrderInfo: input.orderInfo,
    vnp_OrderType: 'other',
    vnp_Locale: 'vn',
    vnp_ReturnUrl: env.VNP_RETURN_URL,
    vnp_IpAddr: input.ipAddr,
    vnp_CreateDate: formatVnpDate(input.createDate),
    vnp_ExpireDate: formatVnpDate(input.expireDate),
  };
  const data = signData(params);
  return `${env.VNP_URL}?${data}&vnp_SecureHash=${hmac(secret, data)}`;
}

/**
 * Kiểm tra chữ ký của dữ liệu VNPay gửi về (IPN hoặc Return URL).
 * Bỏ vnp_SecureHash, vnp_SecureHashType ra, ký lại phần còn lại rồi so sánh.
 * Trả về các tham số vnp_* nếu hợp lệ, null nếu sai chữ ký.
 */
export function verifyReturn(query: Record<string, unknown>): Params | null {
  if (!env.VNP_HASH_SECRET) return null;
  const received = typeof query.vnp_SecureHash === 'string' ? query.vnp_SecureHash.toLowerCase() : '';

  const params: Params = {};
  for (const [key, value] of Object.entries(query)) {
    if (!key.startsWith('vnp_') || key === 'vnp_SecureHash' || key === 'vnp_SecureHashType') continue;
    if (typeof value !== 'string') return null; // tham số lặp (mảng) là dữ liệu bị sửa
    params[key] = value;
  }

  const expected = hmac(env.VNP_HASH_SECRET, signData(params));
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  // So sánh thời gian hằng số: không để lộ chữ ký đúng qua thời gian phản hồi
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return params;
}

// ---------------- Hoàn tiền (vnp_Command=refund) ----------------
// Gửi POST JSON tới VNP_API_URL. Chữ ký request và response là các trường nối bằng "|" theo thứ tự cố định
// trong tài liệu VNPay (khác với cách ký URL thanh toán).

type RefundInput = {
  requestId: string;        // mã yêu cầu, duy nhất trong ngày
  transactionType: '02' | '03'; // 02 hoàn toàn phần, 03 hoàn một phần
  txnRef: string;           // vnp_TxnRef của giao dịch thanh toán gốc
  amount: number;           // số tiền hoàn (đồng)
  transactionNo: string;    // vnp_TransactionNo VNPay trả về khi thanh toán
  transactionDate: string;  // vnp_CreateDate của lần thanh toán gốc
  createBy: string;
  orderInfo: string;        // không dấu
};

export type RefundResult = {
  ok: boolean;              // VNPay nhận lệnh hoàn tiền (vnp_ResponseCode = 00) và chữ ký phản hồi đúng
  responseCode: string | null;
  message: string;
  transactionNo: string | null;
  raw: unknown;
};

const REFUND_RESPONSE_FIELDS = [
  'vnp_ResponseId', 'vnp_Command', 'vnp_ResponseCode', 'vnp_Message', 'vnp_TmnCode', 'vnp_TxnRef', 'vnp_Amount',
  'vnp_BankCode', 'vnp_PayDate', 'vnp_TransactionNo', 'vnp_TransactionType', 'vnp_TransactionStatus', 'vnp_OrderInfo',
];

const REFUND_MESSAGES: Record<string, string> = {
  '00': 'VNPay đã nhận yêu cầu hoàn tiền',
  '02': 'Mã website (TmnCode) không hợp lệ',
  '03': 'Dữ liệu gửi sang sai định dạng',
  '91': 'Không tìm thấy giao dịch cần hoàn',
  '94': 'Giao dịch đã có yêu cầu hoàn tiền, VNPay đang xử lý',
  '95': 'Giao dịch gốc không thành công nên không hoàn được',
  '97': 'Sai chữ ký',
  '99': 'Lỗi khác từ VNPay',
};

export async function requestRefund(input: RefundInput): Promise<RefundResult> {
  const { tmnCode, secret } = getConfig();
  const body = {
    vnp_RequestId: input.requestId,
    vnp_Version: '2.1.0',
    vnp_Command: 'refund',
    vnp_TmnCode: tmnCode,
    vnp_TransactionType: input.transactionType,
    vnp_TxnRef: input.txnRef,
    vnp_Amount: input.amount * 100,
    vnp_TransactionNo: input.transactionNo,
    vnp_TransactionDate: input.transactionDate,
    vnp_CreateBy: input.createBy,
    vnp_CreateDate: formatVnpDate(new Date()),
    vnp_IpAddr: '127.0.0.1',
    vnp_OrderInfo: input.orderInfo,
  };
  const data = [
    body.vnp_RequestId, body.vnp_Version, body.vnp_Command, body.vnp_TmnCode, body.vnp_TransactionType, body.vnp_TxnRef,
    body.vnp_Amount, body.vnp_TransactionNo, body.vnp_TransactionDate, body.vnp_CreateBy, body.vnp_CreateDate,
    body.vnp_IpAddr, body.vnp_OrderInfo,
  ].join('|');

  let raw: Record<string, unknown>;
  try {
    const res = await fetch(env.VNP_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, vnp_SecureHash: hmac(secret, data) }),
      signal: AbortSignal.timeout(15_000),
    });
    raw = (await res.json()) as Record<string, unknown>;
  } catch (err) {
    return { ok: false, responseCode: null, message: `Không gọi được VNPay: ${(err as Error).message}`, transactionNo: null, raw: null };
  }

  const str = (key: string) => (raw[key] === undefined || raw[key] === null ? '' : String(raw[key]));
  const responseCode = str('vnp_ResponseCode') || null;
  const expected = hmac(secret, REFUND_RESPONSE_FIELDS.map(str).join('|'));
  const received = str('vnp_SecureHash').toLowerCase();
  const signed = received.length === expected.length && timingSafeEqual(Buffer.from(expected), Buffer.from(received));

  // Chỉ tin "thành công" khi chữ ký đúng; báo lỗi thì không cần chữ ký (kết quả vẫn là chưa hoàn được)
  if (responseCode === '00' && !signed) {
    return { ok: false, responseCode, message: 'Phản hồi của VNPay sai chữ ký', transactionNo: null, raw };
  }
  return {
    ok: responseCode === '00',
    responseCode,
    message: (responseCode && REFUND_MESSAGES[responseCode]) || str('vnp_Message') || 'Hoàn tiền không thành công',
    transactionNo: str('vnp_TransactionNo') || null,
    raw,
  };
}

// Một số mã phản hồi thường gặp (vnp_ResponseCode)
const RESPONSE_MESSAGES: Record<string, string> = {
  '00': 'Giao dịch thành công',
  '07': 'Trừ tiền thành công nhưng giao dịch bị nghi ngờ',
  '09': 'Thẻ hoặc tài khoản chưa đăng ký Internet Banking',
  '10': 'Xác thực thông tin thẻ hoặc tài khoản sai quá 3 lần',
  '11': 'Đã hết hạn chờ thanh toán',
  '12': 'Thẻ hoặc tài khoản bị khóa',
  '13': 'Nhập sai mật khẩu xác thực giao dịch (OTP)',
  '24': 'Khách hàng hủy giao dịch',
  '51': 'Tài khoản không đủ số dư',
  '65': 'Tài khoản vượt quá hạn mức giao dịch trong ngày',
  '75': 'Ngân hàng thanh toán đang bảo trì',
  '79': 'Nhập sai mật khẩu thanh toán quá số lần quy định',
};
export const responseMessage = (code: string | undefined) =>
  (code && RESPONSE_MESSAGES[code]) || 'Giao dịch không thành công';
