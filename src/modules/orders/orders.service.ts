import { Prisma } from '@prisma/client';
import { env } from '../../config/env';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../middlewares/errorHandler';
import {
  cancelSubOrders, completeSubOrder, generateOrderCode, itemSelect, shopSelect, subOrderTotal, voucherSelect,
} from './orders.common';
import { scheduleOrderExpiry } from './order-expiry.job';
import { applyVouchers, claimVouchers, loadVouchers, recordUsages } from '../vouchers/vouchers.common';
import type { CreateOrderInput, ListMyOrdersQuery } from './orders.schema';

type Db = Prisma.TransactionClient;

// ---------------- Gom giỏ hàng thành các đơn con ----------------

// Thông tin cần để tính tiền: giá, tồn kho, trạng thái, shop, hoa hồng của danh mục sàn
const checkoutSelect = {
  id_cart_item: true,
  quantity: true,
  sku: {
    select: {
      id_sku: true, sku_code: true, size: true, color: true, price: true, stock: true, image_url: true, is_active: true,
      product: {
        select: {
          id_product: true, product_name: true, images: true, status: true,
          category: { select: { commission_rate: true } },
          shop: { select: { id_shop: true, id_user: true, shop_name: true, slug: true, status: true } },
        },
      },
    },
  },
} satisfies Prisma.CartItemSelect;

/**
 * Đọc các món được chọn trong giỏ, kiểm tra còn mua được, tính tiền, gom theo shop và áp voucher.
 * Dùng cho cả xem trước và đặt hàng (khi đặt hàng thì chạy bên trong transaction).
 */
async function buildCheckout(db: Db, id_user: number, cartItemIds: number[], voucherCodes: string[], now = new Date()) {
  const rows = await db.cartItem.findMany({
    where: { id_cart_item: { in: cartItemIds }, id_user },
    orderBy: { id_cart_item: 'asc' },
    select: checkoutSelect,
  });
  if (rows.length !== cartItemIds.length) {
    throw new AppError(404, 'CART_ITEM_NOT_FOUND', 'Có sản phẩm không còn trong giỏ hàng, vui lòng tải lại giỏ');
  }

  const shippingFee = new Prisma.Decimal(env.SHIPPING_FEE);
  const groups = new Map<number, ReturnType<typeof newGroup>>();

  for (const { id_cart_item, quantity, sku } of rows) {
    const { product } = sku;
    const { shop } = product;
    const label = `${product.product_name} (${sku.size}, ${sku.color})`;

    if (shop.id_user === id_user) {
      throw new AppError(422, 'CANNOT_BUY_OWN_PRODUCT', 'Không thể mua sản phẩm của shop mình');
    }
    if (shop.status !== 'ACTIVE' || product.status !== 'ACTIVE' || !sku.is_active) {
      throw new AppError(422, 'SKU_NOT_AVAILABLE', `${label} hiện không được bán`);
    }
    if (quantity > sku.stock) {
      throw new AppError(422, 'INSUFFICIENT_STOCK',
        sku.stock === 0 ? `${label} đã hết hàng` : `${label} chỉ còn ${sku.stock} sản phẩm`);
    }

    const line_total = sku.price.mul(quantity);
    const commission_rate = product.category.commission_rate;
    const commission_amount = line_total.mul(commission_rate).div(100).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);

    let group = groups.get(shop.id_shop);
    if (!group) {
      group = newGroup({ id_shop: shop.id_shop, shop_name: shop.shop_name, slug: shop.slug }, shippingFee);
      groups.set(shop.id_shop, group);
    }
    group.items.push({
      id_cart_item, label,
      id_sku: sku.id_sku, id_product: product.id_product,
      product_name: product.product_name, sku_code: sku.sku_code, size: sku.size, color: sku.color,
      image_url: sku.image_url ?? product.images[0] ?? null,
      unit_price: sku.price, quantity, line_total, commission_rate, commission_amount,
    });
    group.items_total = group.items_total.add(line_total);
    group.commission_amount = group.commission_amount.add(commission_amount);
  }

  // Áp voucher: giảm của shop (người bán chịu) và phần voucher sàn chia về từng đơn con (sàn chịu)
  const vouchers = await loadVouchers(db, id_user, voucherCodes, now);
  const applied = applyVouchers([...groups.values()], vouchers);

  const shops = applied.groups.map((g) => ({
    ...g,
    seller_amount: g.items_total.sub(g.shop_discount).sub(g.commission_amount), // voucher sàn không trừ vào người bán
    total: subOrderTotal(g),
  }));
  const items_total = sum(shops.map((g) => g.items_total));
  const shipping_fee_total = sum(shops.map((g) => g.shipping_fee));
  const shop_discount_total = sum(shops.map((g) => g.shop_discount));
  const platform_discount = sum(shops.map((g) => g.platform_discount));
  const discount_total = shop_discount_total.add(platform_discount);
  return {
    shops, vouchers, platform_voucher: applied.platform_voucher,
    items_total, shipping_fee_total, shop_discount_total, platform_discount, discount_total,
    grand_total: items_total.add(shipping_fee_total).sub(discount_total),
  };
}

function newGroup(shop: { id_shop: number; shop_name: string; slug: string }, shipping_fee: Prisma.Decimal) {
  return {
    shop,
    items: [] as Array<{
      id_cart_item: number; label: string; id_sku: number; id_product: number;
      product_name: string; sku_code: string; size: string; color: string; image_url: string | null;
      unit_price: Prisma.Decimal; quantity: number; line_total: Prisma.Decimal;
      commission_rate: Prisma.Decimal; commission_amount: Prisma.Decimal;
    }>,
    items_total: new Prisma.Decimal(0),
    shipping_fee,
    commission_amount: new Prisma.Decimal(0),
  };
}

const sum = (values: Prisma.Decimal[]) => values.reduce((a, b) => a.add(b), new Prisma.Decimal(0));

// ---------------- Xem trước ----------------

// POST /orders/preview: trang thanh toán hiển thị trước khi bấm "Đặt hàng" (không ghi gì vào CSDL)
export async function preview(id_user: number, cartItemIds: number[], voucherCodes: string[]) {
  const c = await buildCheckout(prisma, id_user, cartItemIds, voucherCodes);
  return {
    shops: c.shops.map((g) => ({
      shop: g.shop,
      items: g.items.map((i) => ({
        id_cart_item: i.id_cart_item, id_sku: i.id_sku, id_product: i.id_product,
        product_name: i.product_name, size: i.size, color: i.color, image_url: i.image_url,
        unit_price: i.unit_price, quantity: i.quantity, line_total: i.line_total,
      })),
      items_total: g.items_total,
      shipping_fee: g.shipping_fee,
      shop_voucher: g.shop_voucher,
      shop_discount: g.shop_discount,
      platform_discount: g.platform_discount,
      total: g.total,
    })),
    platform_voucher: c.platform_voucher,
    items_total: c.items_total,
    shipping_fee_total: c.shipping_fee_total,
    shop_discount_total: c.shop_discount_total,
    platform_discount: c.platform_discount,
    discount_total: c.discount_total,
    grand_total: c.grand_total,
  };
}

// ---------------- Đặt hàng ----------------

/**
 * POST /orders: tạo 1 đơn tổng + mỗi shop 1 đơn con, trong một transaction:
 * 1. Đọc và kiểm tra lại các món (giá, trạng thái, tồn kho có thể đã đổi từ lúc xem trước)
 * 2. Xóa các món khỏi giỏ (đồng thời "giữ" chúng: hai request cùng đặt một giỏ thì chỉ một request xóa được)
 * 3. Trừ tồn kho có điều kiện, theo thứ tự id_sku tăng dần (tránh deadlock)
 * 4. Giữ lượt voucher có điều kiện (còn lượt, đang trong thời gian)
 * 5. Tạo đơn tổng, đơn con, dòng hàng (chụp lại tên, giá, hoa hồng, tiền giảm)
 * 6. Ghi người dùng đã dùng voucher (unique: mỗi người 1 lần)
 * Lỗi ở bất kỳ bước nào thì hủy toàn bộ: giỏ, tồn kho, lượt voucher giữ nguyên, không có đơn nào được tạo.
 */
export async function createOrder(id_user: number, input: CreateOrderInput) {
  const now = new Date();
  const isCod = input.payment_method === 'COD';
  const payment_expires_at = isCod ? null : new Date(now.getTime() + env.ORDER_PAYMENT_TIMEOUT_MINUTES * 60_000);

  const id_order = await prisma.$transaction(async (tx) => {
    const checkout = await buildCheckout(tx, id_user, input.cart_item_ids, input.voucher_codes, now);

    const removed = await tx.cartItem.deleteMany({ where: { id_cart_item: { in: input.cart_item_ids }, id_user } });
    if (removed.count !== input.cart_item_ids.length) {
      throw new AppError(409, 'CART_CHANGED', 'Giỏ hàng vừa thay đổi, vui lòng tải lại');
    }

    const lines = checkout.shops.flatMap((g) => g.items).sort((a, b) => a.id_sku - b.id_sku);
    for (const line of lines) {
      // UPDATE skus SET stock = stock - q WHERE id_sku = ? AND is_active AND stock >= q
      const { count } = await tx.sku.updateMany({
        where: { id_sku: line.id_sku, is_active: true, stock: { gte: line.quantity } },
        data: { stock: { decrement: line.quantity } },
      });
      if (count === 0) throw new AppError(422, 'INSUFFICIENT_STOCK', `${line.label} không đủ hàng`);
    }

    await claimVouchers(tx, checkout.vouchers, now);

    const order_code = generateOrderCode(now);
    const order = await tx.order.create({
      data: {
        order_code,
        id_user,
        receiver_name: input.receiver_name,
        receiver_phone: input.receiver_phone,
        shipping_address: input.shipping_address,
        note: input.note || null,
        payment_method: input.payment_method,
        payment_expires_at,
        items_total: checkout.items_total,
        shipping_fee_total: checkout.shipping_fee_total,
        discount_total: checkout.discount_total,
        grand_total: checkout.grand_total,
        id_platform_voucher: checkout.platform_voucher?.id_voucher ?? null,
        sub_orders: {
          create: checkout.shops.map((g, index) => ({
            sub_order_code: `${order_code}-${index + 1}`,
            id_shop: g.shop.id_shop,
            status: isCod ? 'PENDING' : 'PENDING_PAYMENT',
            items_total: g.items_total,
            shipping_fee: g.shipping_fee,
            shop_discount: g.shop_discount,
            platform_discount: g.platform_discount,
            id_shop_voucher: g.shop_voucher?.id_voucher ?? null,
            commission_amount: g.commission_amount,
            seller_amount: g.seller_amount,
            items: {
              create: g.items.map((i) => ({
                id_sku: i.id_sku, id_product: i.id_product,
                product_name: i.product_name, sku_code: i.sku_code, size: i.size, color: i.color, image_url: i.image_url,
                unit_price: i.unit_price, quantity: i.quantity, line_total: i.line_total,
                commission_rate: i.commission_rate, commission_amount: i.commission_amount,
              })),
            },
          })),
        },
      },
      select: { id_order: true },
    });

    await recordUsages(tx, id_user, order.id_order, checkout.vouchers.map((v) => v.id_voucher));
    return order.id_order;
  }, { timeout: 15_000 });

  // Đơn VNPAY: hẹn giờ tự hủy nếu quá hạn chưa thanh toán.
  // Nếu Redis lỗi lúc này, đơn vẫn được hủy khi server khởi động lại (quét đơn quá hạn).
  if (payment_expires_at) {
    await scheduleOrderExpiry(id_order, payment_expires_at).catch((err) =>
      console.error(`Không hẹn giờ tự hủy được đơn ${id_order}:`, err.message));
  }
  return id_order;
}

// ---------------- Xem đơn ----------------

// Đơn con nhìn từ phía người mua: không có hoa hồng, tiền người bán nhận
const buyerSubOrderSelect = {
  id_sub_order: true, sub_order_code: true, status: true,
  items_total: true, shipping_fee: true, shop_discount: true, platform_discount: true,
  shop_voucher: { select: voucherSelect },
  cancel_reason: true, cancelled_by: true, refund_status: true, refund_reject_reason: true, refunded_at: true,
  created_at: true, confirmed_at: true, shipped_at: true, delivered_at: true, completed_at: true, cancelled_at: true,
  tracking_code: true, returned_at: true, return_reason: true,
  shop: { select: shopSelect },
  items: { select: itemSelect, orderBy: { id_sub_order_item: 'asc' } },
} satisfies Prisma.SubOrderSelect;

const withTotal = <T extends Parameters<typeof subOrderTotal>[0]>(s: T) => ({ ...s, total: subOrderTotal(s) });

// GET /orders: danh sách theo từng đơn con (mỗi shop một thẻ), mới nhất trước
export async function listMine(id_user: number, query: ListMyOrdersQuery) {
  const { status, page, limit } = query;
  const where: Prisma.SubOrderWhereInput = { order: { id_user }, ...(status && { status }) };

  const [rows, total] = await prisma.$transaction([
    prisma.subOrder.findMany({
      where,
      orderBy: [{ created_at: 'desc' }, { id_sub_order: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
      select: {
        ...buyerSubOrderSelect,
        order: { select: { id_order: true, order_code: true, payment_method: true, payment_status: true, payment_expires_at: true } },
      },
    }),
    prisma.subOrder.count({ where }),
  ]);

  return { items: rows.map(withTotal), meta: { page, limit, total, total_pages: Math.ceil(total / limit) } };
}

// GET /orders/:id: chi tiết đơn tổng
export async function getMine(id_user: number, id_order: number) {
  const order = await prisma.order.findFirst({
    where: { id_order, id_user },
    select: {
      id_order: true, order_code: true,
      receiver_name: true, receiver_phone: true, shipping_address: true, note: true,
      payment_method: true, payment_status: true, payment_expires_at: true, paid_at: true,
      items_total: true, shipping_fee_total: true, discount_total: true, grand_total: true,
      platform_voucher: { select: voucherSelect },
      created_at: true,
      sub_orders: { select: buyerSubOrderSelect, orderBy: { id_sub_order: 'asc' } },
    },
  });
  if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');
  return { ...order, sub_orders: order.sub_orders.map(withTotal) };
}

// ---------------- Hủy đơn ----------------

/**
 * PATCH /orders/sub-orders/:id/cancel
 * - Đang chờ thanh toán (VNPAY): hủy cả đơn tổng, vì cả đơn chỉ có một lần thanh toán.
 * - Đang chờ xác nhận: hủy riêng đơn con đó. Đơn đã thanh toán: bắt buộc lý do, tạo yêu cầu hoàn tiền chờ admin duyệt.
 * - Người bán đã xác nhận trở đi: không tự hủy được (422).
 * Trả về chi tiết đơn tổng sau khi hủy.
 */
export async function cancelByBuyer(id_user: number, id_sub_order: number, reason?: string) {
  const sub = await prisma.subOrder.findFirst({
    where: { id_sub_order, order: { id_user } },
    select: { id_order: true, status: true, order: { select: { payment_status: true } } },
  });
  if (!sub) throw new AppError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');

  // Đơn đã thanh toán: hủy kèm yêu cầu hoàn tiền, admin xét lý do nên bắt buộc nhập
  if (sub.status === 'PENDING' && sub.order.payment_status === 'PAID' && (reason ?? '').length < 5) {
    throw new AppError(400, 'REFUND_REASON_REQUIRED', 'Đơn đã thanh toán: vui lòng nhập lý do hủy (tối thiểu 5 ký tự) để được xét hoàn tiền');
  }

  if (sub.status === 'PENDING_PAYMENT') {
    await prisma.$transaction(async (tx) => {
      const siblings = await tx.subOrder.findMany({
        where: { id_order: sub.id_order, status: 'PENDING_PAYMENT' },
        select: { id_sub_order: true },
      });
      await cancelSubOrders(tx, {
        ids: siblings.map((s) => s.id_sub_order), from: ['PENDING_PAYMENT'], by: 'BUYER', reason,
      });
    });
  } else if (sub.status === 'PENDING') {
    await prisma.$transaction((tx) =>
      cancelSubOrders(tx, { ids: [id_sub_order], from: ['PENDING'], by: 'BUYER', reason }));
  } else {
    throw new AppError(422, 'ORDER_NOT_CANCELLABLE', 'Chỉ hủy được đơn đang chờ thanh toán hoặc chờ xác nhận');
  }

  return getMine(id_user, sub.id_order);
}

// PATCH /orders/sub-orders/:id/complete: người mua xác nhận "Đã nhận hàng" (DELIVERED → COMPLETED)
export async function completeByBuyer(id_user: number, id_sub_order: number) {
  const sub = await prisma.subOrder.findFirst({
    where: { id_sub_order, order: { id_user } },
    select: { id_order: true, status: true },
  });
  if (!sub) throw new AppError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');
  if (sub.status !== 'DELIVERED') {
    throw new AppError(422, 'ORDER_NOT_COMPLETABLE', 'Chỉ xác nhận đã nhận hàng với đơn đã giao thành công');
  }
  // Có điều kiện: hệ thống vừa tự hoàn tất cùng lúc thì báo đơn đã đổi trạng thái
  const done = await prisma.$transaction((tx) => completeSubOrder(tx, id_sub_order, { order: { id_user } }));
  if (!done) throw new AppError(409, 'ORDER_STATUS_CHANGED', 'Trạng thái đơn hàng vừa thay đổi, vui lòng tải lại');
  return getMine(id_user, sub.id_order);
}
