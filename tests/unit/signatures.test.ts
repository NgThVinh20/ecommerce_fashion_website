import { describe, expect, it } from 'vitest';
import { buildPaymentUrl, formatVnpDate, parseVnpDate, verifyReturn } from '../../src/lib/vnpay';
import {
  generateTrackingCode,
  signEvent,
  TRACKING_CODE_PATTERN,
  verifyEvent,
  type ShippingEvent,
} from '../../src/lib/shipping';

const queryOf = (url: string) => Object.fromEntries(new URL(url).searchParams.entries());

describe('VNPay', () => {
  const input = {
    txnRef: 'DH261217A7K2QXP1',
    amount: 150_000,
    orderInfo: 'Thanh toan don DH261217A7K2QX',
    ipAddr: '127.0.0.1',
    createDate: new Date('2026-12-17T03:00:00Z'),
    expireDate: new Date('2026-12-17T03:15:00Z'),
  };

  it('định dạng ngày giờ theo GMT+7 và đọc ngược lại được', () => {
    const d = new Date('2026-12-17T17:30:45Z');
    expect(formatVnpDate(d)).toBe('20261218003045');
    expect(parseVnpDate('20261218003045')?.toISOString()).toBe(d.toISOString());
    expect(parseVnpDate('2026-12-18')).toBeNull();
  });

  it('URL thanh toán có số tiền nhân 100 và chữ ký kiểm tra lại được', () => {
    const q = queryOf(buildPaymentUrl(input));
    expect(q.vnp_Amount).toBe('15000000');
    expect(verifyReturn(q)).not.toBeNull();
  });

  it('sửa số tiền hoặc chữ ký thì không qua kiểm tra', () => {
    const q = queryOf(buildPaymentUrl(input));
    expect(verifyReturn({ ...q, vnp_Amount: '100' })).toBeNull();
    expect(
      verifyReturn({ ...q, vnp_SecureHash: q.vnp_SecureHash.replace(/.$/, (c) => (c === '0' ? '1' : '0')) }),
    ).toBeNull();
  });

  it('tham số bị lặp (mảng) bị coi là dữ liệu đã bị sửa', () => {
    const q = queryOf(buildPaymentUrl(input));
    expect(verifyReturn({ ...q, vnp_TxnRef: [q.vnp_TxnRef, 'X'] })).toBeNull();
  });
});

describe('Webhook vận chuyển', () => {
  const event: ShippingEvent = { tracking_code: 'VDABCDEFGH23', status: 'DELIVERED', timestamp: 1_797_400_000_000 };

  it('mã vận đơn đúng định dạng VD + 10 ký tự', () => {
    for (let i = 0; i < 50; i++) expect(generateTrackingCode()).toMatch(TRACKING_CODE_PATTERN);
  });

  it('chữ ký đúng thì hợp lệ', () => {
    expect(verifyEvent(event, signEvent(event))).toBe(true);
  });

  it('đổi trạng thái hoặc thời điểm gửi thì chữ ký cũ không còn hợp lệ', () => {
    const sig = signEvent(event);
    expect(verifyEvent({ ...event, status: 'FAILED' }, sig)).toBe(false);
    expect(verifyEvent({ ...event, timestamp: event.timestamp + 1 }, sig)).toBe(false);
  });

  it('thiếu chữ ký hoặc sai định dạng thì từ chối', () => {
    expect(verifyEvent(event, undefined)).toBe(false);
    expect(verifyEvent(event, 'abc')).toBe(false);
  });
});
