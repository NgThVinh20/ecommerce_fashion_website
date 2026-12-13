// Dữ liệu mẫu bổ sung cho demo các màn hình quản trị, chạy sau bộ dữ liệu cơ bản trong seed-demo.ts:
//  - shop ở các trạng thái chờ duyệt / bị từ chối / bị khóa, sản phẩm bị cấm / bị ẩn, nhánh danh mục 3 cấp chưa có sản phẩm
//  - voucher sàn (còn hạn, sắp hết lượt, hết hạn, chưa bắt đầu) và các đơn dùng voucher
//  - đơn hàng đủ trạng thái: hủy bởi người mua / người bán, giao thất bại, VNPay chờ thanh toán và đã thanh toán, yêu cầu hoàn tiền
//  - lệnh rút tiền: chờ chuyển khoản, đã chuyển, bị từ chối, người bán tự hủy
//  - vài đánh giá bị admin ẩn
//
// Mọi thứ đi qua đúng các hàm nghiệp vụ của backend (giống seed-demo.ts), TRỪ kết quả hoàn tiền thành công / thất bại:
// bước đó phải gọi API hoàn tiền thật của VNPay, nên seed ghi thẳng kết quả vào CSDL (giao dịch giả lập, có ghi chú trong bản ghi).
import { createHmac } from 'node:crypto';
import type { Shop, User } from '@prisma/client';
import { env } from '../../src/config/env';
import { prisma } from '../../src/lib/prisma';
import { slugify } from '../../src/lib/slug';
import { guessProvince } from '../../src/lib/provinces';
import { formatVnpDate } from '../../src/lib/vnpay';
import { signEvent, type ShippingEvent } from '../../src/lib/shipping';
import * as ordersService from '../../src/modules/orders/orders.service';
import { subOrderTotal } from '../../src/modules/orders/orders.common';
import * as shopOrders from '../../src/modules/orders/shop/shop-orders.service';
import * as paymentsService from '../../src/modules/payments/payments.service';
import * as refundsService from '../../src/modules/payments/refunds.service';
import * as reviewsAdmin from '../../src/modules/reviews/admin/admin-reviews.service';
import { handleWebhook } from '../../src/modules/shipping/shipping.service';
import * as walletShop from '../../src/modules/wallet/shop/shop-wallet.service';
import * as walletAdmin from '../../src/modules/wallet/admin/admin-withdrawals.service';
import * as cartService from '../../src/modules/cart/cart.service';
import { BUYERS, SHOPS } from './demo-data';

// ---------------- Dữ liệu cố định ----------------

const DEMO_DOMAIN = '@fmtlu.test';
const SAMPLE_MARK = '(mẫu)'; // đuôi tên voucher sàn mẫu: chỉ xóa voucher có đuôi này khi chạy lại, không đụng voucher thật trùng mã

/** Shop ở các trạng thái khác ACTIVE (chủ shop không có sản phẩm / đơn hàng) */
export const EXTRA_SHOPS = [
  { key: 'choduyet1', status: 'PENDING', owner: 'Đặng Thu Trang', shop_name: 'Trang Boutique', tax_code: '0109000201', phone: '0912000301',
    address: '34 Tô Hiến Thành, Hai Bà Trưng, Hà Nội', description: 'Váy đầm và phụ kiện thiết kế nhỏ, may theo số đo.', bank: ['BIDV', '2110000201', 'DANG THU TRANG'] },
  { key: 'choduyet2', status: 'PENDING', owner: 'Bùi Quang Huy', shop_name: 'Huy Menswear', tax_code: '0109000202', phone: '0912000302',
    address: '90 Láng Hạ, Đống Đa, Hà Nội', description: 'Áo sơ mi, quần tây công sở nam.', bank: ['VPBank', '1900000202', 'BUI QUANG HUY'] },
  { key: 'tuchoi', status: 'REJECTED', owner: 'Ngô Mai Lan', shop_name: 'Lan Vintage', tax_code: '0109000203', phone: '0912000303',
    address: '7 Hàng Bài, Hoàn Kiếm, Hà Nội', description: 'Đồ vintage tuyển chọn.', bank: ['MB Bank', '0600000203', 'NGO MAI LAN'],
    reject_reason: 'Mã số thuế không khớp với thông tin chủ shop. Vui lòng kiểm tra lại và gửi lại hồ sơ.' },
  { key: 'bikhoa', status: 'LOCKED', owner: 'Lý Văn Tâm', shop_name: 'Tâm Fashion Outlet', tax_code: '0109000204', phone: '0912000304',
    address: '15 Nguyễn Thị Minh Khai, Quận 1, TP. Hồ Chí Minh', description: 'Hàng outlet giảm giá.', bank: ['ACB', '2400000204', 'LY VAN TAM'],
    lock_reason: 'Nhiều khách phản ánh hàng không đúng mô tả. Shop bị khóa để xác minh.' },
] as const;

const now = () => Date.now();
const DAY = 86_400_000;

/** Voucher sàn mẫu: bảy voucher đang dùng được (một cái sắp hết lượt), một hết hạn, một chưa bắt đầu */
export const PLATFORM_VOUCHERS = [
  { code: 'FMTLU10', name: `Giảm 10% toàn sàn ${SAMPLE_MARK}`, type: 'PERCENT', value: 10, max: 50_000, min: 200_000, limit: 200, startDays: -3, endDays: 60 },
  { code: 'FMTLU30K', name: `Giảm 30k đơn từ 300k ${SAMPLE_MARK}`, type: 'FIXED', value: 30_000, max: null, min: 300_000, limit: 100, startDays: -3, endDays: 60 },
  { code: 'NEWUSER15', name: `Giảm 15% cho khách mới ${SAMPLE_MARK}`, type: 'PERCENT', value: 15, max: 60_000, min: 150_000, limit: 500, startDays: -3, endDays: 90 },
  { code: 'FMTLU50K', name: `Giảm 50k đơn từ 500k ${SAMPLE_MARK}`, type: 'FIXED', value: 50_000, max: null, min: 500_000, limit: 150, startDays: -3, endDays: 60 },
  { code: 'CUOINAM20', name: `Ưu đãi cuối năm giảm 20% ${SAMPLE_MARK}`, type: 'PERCENT', value: 20, max: 100_000, min: 800_000, limit: 100, startDays: -2, endDays: 30 },
  { code: 'FMTLU100K', name: `Giảm 100k đơn từ 1,5 triệu ${SAMPLE_MARK}`, type: 'FIXED', value: 100_000, max: null, min: 1_500_000, limit: 50, startDays: -3, endDays: 45 },
  { code: 'SAPHET5', name: `Flash sale chỉ 5 lượt ${SAMPLE_MARK}`, type: 'FIXED', value: 20_000, max: null, min: 100_000, limit: 5, startDays: -1, endDays: 14 },
  { code: 'HETHAN15', name: `Khuyến mãi tháng trước ${SAMPLE_MARK}`, type: 'PERCENT', value: 15, max: 60_000, min: 150_000, limit: 100, startDays: -40, endDays: -5 },
  { code: 'SAPDIENRA', name: `Khuyến mãi cuối năm ${SAMPLE_MARK}`, type: 'PERCENT', value: 20, max: 100_000, min: 300_000, limit: 100, startDays: 10, endDays: 40 },
] as const;
export const EXTRA_VOUCHER_CODES: string[] = PLATFORM_VOUCHERS.map((v) => v.code);
export const EXTRA_SHOP_NAMES: string[] = EXTRA_SHOPS.map((s) => s.shop_name);
export { SAMPLE_MARK };

// Nhánh danh mục 3 cấp chưa có sản phẩm: admin demo sửa, thêm loại con, xóa
const EXTRA_CATEGORY_TREE = ['Đồ thể thao', 'Đồ tập', ['Áo tập', 'Quần tập']] as const;

// ---------------- Kiểu và tiện ích ----------------

type DemoShop = { shop: Shop; products: number[] };
export type ExtraContext = {
  shops: DemoShop[];
  buyers: User[];
  hash_password: string;
  rand: () => number;
  pick: <T>(xs: readonly T[]) => T;
  log: (msg: string) => void;
};

type Placed = { id_order: number; buyer: User; subs: { id_sub_order: number; shop: Shop; items: number[] }[] };
type Stage = 'PENDING' | 'CONFIRMED' | 'SHIPPING' | 'DELIVERED' | 'COMPLETED';

export type ExtraResult = {
  shops: number; products: number; orders: number; withdrawals: number; hiddenReviews: number; platformVouchers: number; warnings: string[];
};

// ---------------- Chữ ký IPN của VNPay (giả lập máy chủ VNPay gọi về) ----------------
// Cùng cách ký với src/lib/vnpay.ts: tham số vnp_* sắp xếp theo tên, mã hóa (dấu cách thành +), HMAC-SHA512.

const encode = (v: string) => encodeURIComponent(v).replace(/%20/g, '+');
const signQuery = (params: Record<string, string>, secret: string) => {
  const data = Object.keys(params).sort().map((k) => `${encode(k)}=${encode(params[k])}`).join('&');
  return createHmac('sha512', secret).update(Buffer.from(data, 'utf-8')).digest('hex');
};

// ---------------- Chạy tất cả ----------------

export async function createExtras(ctx: ExtraContext): Promise<ExtraResult> {
  const result: ExtraResult = { shops: 0, products: 0, orders: 0, withdrawals: 0, hiddenReviews: 0, platformVouchers: 0, warnings: [] };
  const warn = (msg: string) => { result.warnings.push(msg); console.warn(`  ! ${msg}`); };
  const vnpayReady = !!env.VNP_TMN_CODE && !!env.VNP_HASH_SECRET;
  if (!vnpayReady) warn('Thiếu VNP_TMN_CODE / VNP_HASH_SECRET trong .env: bỏ qua các đơn VNPay và hoàn tiền');

  result.shops = await createShopStates(ctx);
  await createExtraCategories(ctx);
  result.platformVouchers = await createPlatformVouchers();
  result.orders = await createExtraOrders(ctx, vnpayReady, warn);
  result.products = await createProductStates(ctx);
  result.withdrawals = await createWithdrawals(ctx, warn);
  result.hiddenReviews = await hideSomeReviews(ctx);
  return result;
}

// ---------------- Shop chờ duyệt / bị từ chối / bị khóa ----------------

async function createShopStates(ctx: ExtraContext) {
  for (const s of EXTRA_SHOPS) {
    const owner = await prisma.user.create({
      data: {
        fullname: s.owner, email: `seller-${s.key}${DEMO_DOMAIN}`, hash_password: ctx.hash_password, phone_number: s.phone,
        role: s.status === 'LOCKED' ? 'SELLER' : 'CUSTOMER', // shop đã từng được duyệt thì chủ shop đã là SELLER
        email_verified: true,
      },
    });
    await prisma.shop.create({
      data: {
        id_user: owner.id_user, shop_name: s.shop_name, slug: slugify(s.shop_name), description: s.description,
        address: s.address, province: guessProvince(s.address), phone_number: s.phone, status: s.status, tax_code: s.tax_code,
        bank_name: s.bank[0], bank_account_number: s.bank[1], bank_account_name: s.bank[2],
        reject_reason: 'reject_reason' in s ? s.reject_reason : null,
        lock_reason: 'lock_reason' in s ? s.lock_reason : null,
        created_at: new Date(now() - (3 + EXTRA_SHOPS.indexOf(s)) * DAY),
      },
    });
  }
  ctx.log(`Shop ở các trạng thái khác: ${EXTRA_SHOPS.length} (2 chờ duyệt, 1 bị từ chối, 1 bị khóa)`);
  return EXTRA_SHOPS.length;
}

// ---------------- Danh mục 3 cấp chưa có sản phẩm ----------------

async function createExtraCategories(ctx: ExtraContext) {
  // Loại "Phụ kiện > Giày dép" của bản mẫu cũ đã chuyển thành nhóm "Giày dép" riêng: dọn loại cũ nếu rỗng
  const oldShoes = await prisma.category.findFirst({
    where: { category_name: 'Giày dép', parent: { category_name: 'Phụ kiện', id_categories_parent: null } },
    include: { _count: { select: { children: true, products: true } } },
  });
  if (oldShoes && oldShoes._count.children === 0 && oldShoes._count.products === 0) {
    await prisma.category.delete({ where: { id_category: oldShoes.id_category } });
  }
  const [rootName, midName, leaves] = EXTRA_CATEGORY_TREE;
  const root = (await prisma.category.findFirst({ where: { category_name: rootName, id_categories_parent: null } }))
    ?? (await prisma.category.create({ data: { category_name: rootName, level: 1, commission_rate: 6 } }));
  const mid = (await prisma.category.findFirst({ where: { category_name: midName, id_categories_parent: root.id_category } }))
    ?? (await prisma.category.create({ data: { category_name: midName, id_categories_parent: root.id_category, level: 2, commission_rate: 6 } }));
  for (const name of leaves) {
    const exists = await prisma.category.findFirst({ where: { category_name: name, id_categories_parent: mid.id_category } });
    if (!exists) await prisma.category.create({ data: { category_name: name, id_categories_parent: mid.id_category, level: 3, commission_rate: 8 } });
  }
  ctx.log(`Danh mục 3 cấp chưa có sản phẩm: ${rootName} > ${midName} > ${leaves.join(', ')}`);
}

// ---------------- Voucher sàn ----------------

async function createPlatformVouchers() {
  for (const v of PLATFORM_VOUCHERS) {
    await prisma.voucher.create({
      data: {
        scope: 'PLATFORM', id_shop: null, code: v.code, name: v.name, discount_type: v.type, discount_value: v.value,
        max_discount: v.max, min_order_value: v.min, usage_limit: v.limit,
        start_at: new Date(now() + v.startDays * DAY), end_at: new Date(now() + v.endDays * DAY),
      },
    });
  }
  return PLATFORM_VOUCHERS.length;
}

// ---------------- Đơn hàng ----------------

function makeHelpers(ctx: ExtraContext) {
  const shopById = new Map(ctx.shops.map((s) => [s.shop.id_shop, s.shop]));

  /** Thêm vào giỏ rồi đặt hàng: mỗi shop trong shopIdx lấy `lines` sản phẩm, mỗi sản phẩm `qty` cái */
  async function place(buyerIdx: number, shopIdx: number[], opts: { method: 'COD' | 'VNPAY'; vouchers?: string[]; qty?: number; lines?: number }): Promise<Placed | null> {
    const buyer = ctx.buyers[buyerIdx % ctx.buyers.length];
    const info = BUYERS[buyerIdx % BUYERS.length];
    const cartIds: number[] = [];
    for (const si of shopIdx) {
      const used = new Set<number>();
      for (let l = 0; l < (opts.lines ?? 1); l++) {
        const candidates = ctx.shops[si].products.filter((p) => !used.has(p));
        const id_product = ctx.pick(candidates);
        used.add(id_product);
        const skus = await prisma.sku.findMany({ where: { id_product, is_active: true, stock: { gte: 5 } }, select: { id_sku: true } });
        if (skus.length === 0) continue;
        const added = await cartService.addItem(buyer.id_user, { id_sku: ctx.pick(skus).id_sku, quantity: opts.qty ?? 1 });
        cartIds.push(added.item.id_cart_item);
      }
    }
    if (cartIds.length === 0) return null;
    const id_order = await ordersService.createOrder(buyer.id_user, {
      cart_item_ids: cartIds, voucher_codes: opts.vouchers ?? [],
      receiver_name: info.fullname, receiver_phone: info.phone, shipping_address: info.address, payment_method: opts.method,
    });
    const subs = (await prisma.subOrder.findMany({
      where: { id_order }, orderBy: { id_sub_order: 'asc' },
      select: { id_sub_order: true, id_shop: true, items: { select: { id_sub_order_item: true } } },
    })).map((s) => ({ id_sub_order: s.id_sub_order, shop: shopById.get(s.id_shop)!, items: s.items.map((i) => i.id_sub_order_item) }));
    return { id_order, buyer, subs };
  }

  /** VNPay: tạo giao dịch như khi người mua bấm Thanh toán, rồi giả lập máy chủ VNPay gọi IPN báo thành công */
  async function payByIpn(o: Placed) {
    const pay = await paymentsService.createVnpayUrl(o.buyer.id_user, o.id_order, '127.0.0.1');
    const params: Record<string, string> = {
      vnp_Amount: String(Number(pay.amount) * 100),
      vnp_BankCode: 'NCB',
      vnp_BankTranNo: `VNP${String(Math.floor(ctx.rand() * 1e8)).padStart(8, '0')}`,
      vnp_CardType: 'ATM',
      vnp_OrderInfo: `Thanh toan don hang ${pay.txn_ref}`,
      vnp_PayDate: formatVnpDate(new Date()),
      vnp_ResponseCode: '00',
      vnp_TmnCode: env.VNP_TMN_CODE!,
      vnp_TransactionNo: String(10_000_000 + Math.floor(ctx.rand() * 89_999_999)),
      vnp_TransactionStatus: '00',
      vnp_TxnRef: pay.txn_ref,
    };
    const res = await paymentsService.handleIpn({ ...params, vnp_SecureHash: signQuery(params, env.VNP_HASH_SECRET!) });
    if (res.RspCode !== '00') throw new Error(`IPN giả lập bị từ chối (${res.RspCode} ${res.Message})`);
  }

  /** Đưa các đơn con của đơn tới trạng thái đích, đi qua đúng các bước nghiệp vụ (đơn PENDING thì dừng ngay) */
  async function advance(o: Placed, target: Stage) {
    for (const sub of o.subs) {
      if (target === 'PENDING') continue;
      await shopOrders.confirm(sub.shop, sub.id_sub_order);
      if (target === 'CONFIRMED') continue;
      const shipped = await shopOrders.ship(sub.shop, sub.id_sub_order);
      if (target === 'SHIPPING') continue;
      const event: ShippingEvent = { tracking_code: shipped.tracking_code!, status: 'DELIVERED', timestamp: Date.now() };
      await handleWebhook(event, signEvent(event));
      if (target === 'DELIVERED') continue;
      await ordersService.completeByBuyer(o.buyer.id_user, sub.id_sub_order);
    }
  }

  /** Giao thất bại: đơn vị vận chuyển báo FAILED, đơn chuyển sang RETURNED */
  async function failDelivery(o: Placed, reason: string) {
    for (const sub of o.subs) {
      await shopOrders.confirm(sub.shop, sub.id_sub_order);
      const shipped = await shopOrders.ship(sub.shop, sub.id_sub_order);
      const event: ShippingEvent = { tracking_code: shipped.tracking_code!, status: 'FAILED', reason, timestamp: Date.now() };
      await handleWebhook(event, signEvent(event));
    }
  }

  /**
   * Kết quả hoàn tiền của VNPay (thành công / thất bại): ghi thẳng vào CSDL vì không gọi API VNPay thật khi tạo dữ liệu mẫu.
   * Dùng cho đơn VNPay đã thanh toán, người mua đã hủy (REQUESTED).
   */
  async function simulateRefund(id_sub_order: number, outcome: 'REFUNDED' | 'FAILED') {
    const sub = await prisma.subOrder.findUniqueOrThrow({
      where: { id_sub_order },
      select: {
        id_order: true, items_total: true, shipping_fee: true, shop_discount: true, platform_discount: true,
        order: { select: { payments: { where: { status: 'SUCCESS' }, take: 1, select: { id_payment: true, amount: true, vnp_transaction_no: true } } } },
      },
    });
    const payment = sub.order.payments[0];
    const amount = subOrderTotal(sub);
    await prisma.$transaction(async (tx) => {
      await tx.refund.create({
        data: {
          id_sub_order, id_payment: payment.id_payment, amount,
          transaction_type: amount.equals(payment.amount) ? '02' : '03',
          request_id: `RFDEMO${Date.now()}${String(Math.floor(ctx.rand() * 1e6)).padStart(6, '0')}`,
          status: outcome === 'REFUNDED' ? 'SUCCESS' : 'FAILED',
          created_by: 'seed-demo',
          response_code: outcome === 'REFUNDED' ? '00' : '94',
          message: outcome === 'REFUNDED' ? 'Dữ liệu mẫu: giao dịch hoàn tiền giả lập' : 'Dữ liệu mẫu: VNPay từ chối (giả lập)',
          vnp_transaction_no: outcome === 'REFUNDED' ? payment.vnp_transaction_no : null,
        },
      });
      await tx.subOrder.update({
        where: { id_sub_order },
        data: { refund_status: outcome, refunded_at: outcome === 'REFUNDED' ? new Date() : null },
      });
      if (outcome === 'REFUNDED') {
        // Mọi đơn con đều đã hủy và đã hoàn tiền thì đơn tổng chuyển REFUNDED (giống refunds.service)
        const pending = await tx.subOrder.count({ where: { id_order: sub.id_order, NOT: { refund_status: 'REFUNDED' } } });
        if (pending === 0) await tx.order.update({ where: { id_order: sub.id_order }, data: { payment_status: 'REFUNDED' } });
      }
    });
  }

  return { place, payByIpn, advance, failDelivery, simulateRefund };
}

async function createExtraOrders(ctx: ExtraContext, vnpayReady: boolean, warn: (m: string) => void) {
  const h = makeHelpers(ctx);
  let count = 0;
  const step = async (label: string, fn: () => Promise<Placed | null | void>) => {
    try {
      await fn();
      count++;
    } catch (err) {
      warn(`Bỏ qua đơn "${label}": ${(err as { message?: string }).message ?? err}`);
    }
  };
  const SHOP_VOUCHER = (shopIdx: number, i = 0) => SHOPS[shopIdx].vouchers[i].code;

  // 1. Người mua hủy đơn COD (chờ xác nhận)
  const buyerCancelReasons: (string | undefined)[] = [undefined, 'Đặt nhầm size, muốn đặt lại', 'Tìm được nơi bán giá rẻ hơn'];
  for (const [i, reason] of buyerCancelReasons.entries()) {
    await step(`người mua hủy ${i + 1}`, async () => {
      const o = await h.place(i, [4 + i], { method: 'COD' });
      if (o) await ordersService.cancelByBuyer(o.buyer.id_user, o.subs[0].id_sub_order, reason);
    });
  }

  // 2. Người bán hủy đơn COD (chờ xác nhận hoặc đã xác nhận)
  const sellerCancelReasons = ['Hết hàng thực tế, xin lỗi bạn', 'Sản phẩm lỗi đường may, shop xin hủy', 'Không liên lạc được với người nhận'];
  for (const [i, reason] of sellerCancelReasons.entries()) {
    await step(`người bán hủy ${i + 1}`, async () => {
      const o = await h.place(3 + i, [6 + i], { method: 'COD' });
      if (!o) return;
      if (i === 0) await shopOrders.confirm(o.subs[0].shop, o.subs[0].id_sub_order); // một đơn hủy sau khi đã xác nhận
      await shopOrders.cancel(o.subs[0].shop, o.subs[0].id_sub_order, reason);
    });
  }

  // 3. Giao thất bại (đơn COD): hoàn kho, trả voucher
  const failReasons = ['Người nhận không nghe máy sau 3 lần gọi', 'Khách từ chối nhận hàng', 'Sai địa chỉ giao hàng'];
  for (const [i, reason] of failReasons.entries()) {
    await step(`giao thất bại ${i + 1}`, async () => {
      const o = await h.place(i, [1 + i], { method: 'COD' });
      if (o) await h.failDelivery(o, reason);
    });
  }

  // 4. Đơn dùng voucher (COD, hoàn tất): voucher sàn + voucher shop, và 4 đơn dùng voucher sắp hết lượt
  const voucherOrders: { buyer: number; shop: number; codes: string[] }[] = [
    { buyer: 0, shop: 0, codes: ['FMTLU10', SHOP_VOUCHER(0, 1)] },
    { buyer: 1, shop: 0, codes: ['FMTLU30K', SHOP_VOUCHER(0, 0)] },
    { buyer: 2, shop: 1, codes: ['FMTLU10', SHOP_VOUCHER(1)] },
    { buyer: 3, shop: 2, codes: ['FMTLU30K', SHOP_VOUCHER(2)] },
    { buyer: 4, shop: 3, codes: ['FMTLU10', SHOP_VOUCHER(3)] },
    ...[0, 1, 2, 3].map((b) => ({ buyer: b, shop: 4 + (b % 3), codes: ['SAPHET5'] })), // còn 1 lượt
  ];
  for (const [i, v] of voucherOrders.entries()) {
    await step(`dùng voucher ${i + 1}`, async () => {
      const o = await h.place(v.buyer, [v.shop], { method: 'COD', vouchers: v.codes, qty: 2 });
      if (o) await h.advance(o, 'COMPLETED');
    });
  }

  if (!vnpayReady) return count;

  // 5. VNPay chưa thanh toán: giữ trạng thái chờ thanh toán lâu hơn hạn mặc định để demo không bị tự hủy
  for (const [i, shop] of [0, 1, 2].entries()) {
    await step(`VNPay chờ thanh toán ${i + 1}`, async () => {
      const o = await h.place([0, 3, 4][i], [shop], { method: 'VNPAY' });
      if (o) await prisma.order.update({ where: { id_order: o.id_order }, data: { payment_expires_at: new Date(now() + 30 * DAY) } });
    });
  }

  // 6. VNPay đã thanh toán ở nhiều trạng thái
  const paid: { buyer: number; shop: number; stage: Stage }[] = [
    { buyer: 1, shop: 3, stage: 'PENDING' }, { buyer: 2, shop: 4, stage: 'PENDING' }, { buyer: 5, shop: 5, stage: 'PENDING' },
    { buyer: 0, shop: 5, stage: 'CONFIRMED' }, { buyer: 3, shop: 6, stage: 'CONFIRMED' },
    { buyer: 1, shop: 6, stage: 'SHIPPING' }, { buyer: 4, shop: 7, stage: 'SHIPPING' },
    { buyer: 2, shop: 8, stage: 'DELIVERED' },
    ...[0, 1, 2, 3, 4, 5].map((b) => ({ buyer: b, shop: b, stage: 'COMPLETED' as Stage })),
  ];
  for (const [i, p] of paid.entries()) {
    await step(`VNPay đã thanh toán ${i + 1} (${p.stage})`, async () => {
      const o = await h.place(p.buyer, [p.shop], { method: 'VNPAY', qty: 2 });
      if (!o) return;
      await h.payByIpn(o);
      await h.advance(o, p.stage);
    });
  }

  // 7. Hoàn tiền: người mua hủy đơn đã thanh toán → yêu cầu chờ admin; admin từ chối; kết quả VNPay (giả lập)
  const refunds: { buyer: number; shop: number; reason: string; outcome: 'REQUESTED' | 'REJECTED' | 'REFUNDED' | 'FAILED'; adminNote?: string }[] = [
    { buyer: 2, shop: 7, reason: 'Muốn đổi sang sản phẩm khác', outcome: 'REQUESTED' },
    { buyer: 5, shop: 8, reason: 'Đặt trùng đơn hai lần', outcome: 'REQUESTED' },
    { buyer: 4, shop: 9, reason: 'Không cần nữa', outcome: 'REJECTED', adminNote: 'Lý do hủy chưa rõ ràng, vui lòng liên hệ shop trước khi hủy đơn đã thanh toán' },
    { buyer: 0, shop: 8, reason: 'Đặt nhầm màu, shop đã đồng ý hoàn', outcome: 'REFUNDED' },
    { buyer: 3, shop: 9, reason: 'Địa chỉ nhận hàng nhập sai', outcome: 'REFUNDED' },
    { buyer: 1, shop: 2, reason: 'Đổi ý không muốn mua nữa', outcome: 'FAILED' },
  ];
  for (const [i, r] of refunds.entries()) {
    await step(`hoàn tiền ${i + 1} (${r.outcome})`, async () => {
      const o = await h.place(r.buyer, [r.shop], { method: 'VNPAY', qty: 1 });
      if (!o) return;
      await h.payByIpn(o);
      const sub = o.subs[0].id_sub_order;
      await ordersService.cancelByBuyer(o.buyer.id_user, sub, r.reason); // refund_status = REQUESTED
      if (r.outcome === 'REJECTED') await refundsService.reject(sub, r.adminNote!);
      if (r.outcome === 'REFUNDED' || r.outcome === 'FAILED') await h.simulateRefund(sub, r.outcome);
    });
  }
  return count;
}

// ---------------- Sản phẩm bị cấm / bị ẩn (sau khi đã có đơn, để đơn không chọn nhầm) ----------------

async function createProductStates(ctx: ExtraContext) {
  const plan = [
    { shop: 2, index: 8, status: 'BANNED' as const, ban_reason: 'Hình ảnh sản phẩm không phải do shop chụp, vi phạm quy định đăng bán.' },
    { shop: 4, index: 8, status: 'BANNED' as const, ban_reason: 'Mô tả không đúng với sản phẩm thực tế theo phản ánh của khách hàng.' },
    { shop: 3, index: 9, status: 'HIDDEN' as const, ban_reason: null },
  ];
  for (const p of plan) {
    await prisma.product.update({
      where: { id_product: ctx.shops[p.shop].products[p.index] },
      data: { status: p.status, ban_reason: p.ban_reason, is_featured: false, featured_order: null },
    });
  }
  ctx.log('Sản phẩm: 2 bị cấm (có lý do), 1 bị shop ẩn');
  return plan.length;
}

// ---------------- Lệnh rút tiền ----------------

async function createWithdrawals(ctx: ExtraContext, warn: (m: string) => void) {
  const admin = await prisma.user.findFirst({ where: { role: 'ADMIN' }, select: { id_user: true }, orderBy: { id_user: 'asc' } });
  if (!admin) warn('Chưa có tài khoản admin (yarn prisma db seed): chỉ tạo lệnh rút chờ chuyển khoản và lệnh người bán tự hủy');

  const available = async (shopIdx: number) => {
    const s = await prisma.shop.findUniqueOrThrow({ where: { id_shop: ctx.shops[shopIdx].shop.id_shop } });
    return { shop: s, balance: s.available_balance.toNumber() };
  };
  const amountOf = (balance: number, share: number) => Math.max(env.WITHDRAWAL_MIN_AMOUNT, Math.floor((balance * share) / 10_000) * 10_000);

  // [shop, kết quả]: mỗi shop một kiểu; shop 5 rút hai lần trong tháng để thấy phí lần hai
  const plan: { shop: number; share: number; outcome: 'PENDING' | 'PAID' | 'REJECTED' | 'CANCELLED' }[] = [
    { shop: 0, share: 0.4, outcome: 'PENDING' },
    { shop: 1, share: 0.4, outcome: 'PENDING' },
    { shop: 2, share: 0.5, outcome: 'PAID' },
    { shop: 3, share: 0.5, outcome: 'REJECTED' },
    { shop: 4, share: 0.3, outcome: 'CANCELLED' },
    { shop: 5, share: 0.3, outcome: 'PAID' },
    { shop: 5, share: 0.2, outcome: 'PENDING' },
  ];
  let created = 0;
  for (const p of plan) {
    try {
      const { shop, balance } = await available(p.shop);
      const amount = amountOf(balance, p.share);
      if (balance < amount + env.WITHDRAWAL_FEE) { warn(`Shop ${shop.shop_name}: số dư khả dụng ${balance}đ không đủ để tạo lệnh rút mẫu`); continue; }
      const w = await walletShop.createWithdrawal(shop, amount);
      const id = (w as { id_withdrawal: number }).id_withdrawal;
      if (p.outcome === 'PAID' && admin) await walletAdmin.markPaid(id, admin.id_user, `FT${Date.now().toString().slice(-10)}`);
      if (p.outcome === 'REJECTED' && admin) await walletAdmin.reject(id, admin.id_user, 'Tên chủ tài khoản ngân hàng không khớp với hồ sơ shop');
      if (p.outcome === 'CANCELLED') await walletShop.cancelWithdrawal(shop, id);
      created++;
    } catch (err) {
      warn(`Bỏ qua lệnh rút (shop ${p.shop + 1}, ${p.outcome}): ${(err as { message?: string }).message ?? err}`);
    }
  }
  ctx.log(`Lệnh rút tiền: ${created}`);
  return created;
}

// ---------------- Đánh giá bị admin ẩn ----------------

async function hideSomeReviews(ctx: ExtraContext) {
  const reasons = [
    'Nội dung đánh giá chứa lời lẽ không phù hợp.',
    'Đánh giá không liên quan đến sản phẩm.',
    'Nội dung trùng lặp, nghi ngờ đánh giá không có thật.',
  ];
  const reviews = await prisma.review.findMany({
    where: { status: 'VISIBLE', rating: { lte: 3 }, user: { email: { endsWith: DEMO_DOMAIN } } },
    orderBy: { id_review: 'asc' }, take: reasons.length, select: { id_review: true },
  });
  for (const [i, r] of reviews.entries()) await reviewsAdmin.hide(r.id_review, reasons[i]);
  ctx.log(`Đánh giá bị admin ẩn: ${reviews.length}`);
  return reviews.length;
}
