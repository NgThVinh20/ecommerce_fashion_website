// Tạo dữ liệu mẫu để demo: 10 shop × 10 sản phẩm, voucher shop, danh mục shop, sản phẩm nổi bật,
// 6 khách hàng và khoảng 60 đơn hàng (phần lớn đã hoàn tất, có đánh giá).
// Kèm bộ bổ sung (prisma/demo/extra.ts) cho các màn hình quản trị: shop chờ duyệt / bị từ chối / bị khóa, sản phẩm bị cấm,
// voucher sàn, đơn hủy / giao thất bại / VNPay / hoàn tiền, lệnh rút tiền, đánh giá bị ẩn.
//
// Chạy:  yarn seed:demo
// Cần:   backend .env đầy đủ (DATABASE_URL, REDIS_URL, CLOUDINARY_*, SHIPPING_WEBHOOK_SECRET), PostgreSQL + Redis đang chạy.
//
// - Mọi tài khoản mẫu có email đuôi @fmtlu.test. Chạy lại: xóa toàn bộ dữ liệu mẫu cũ rồi tạo lại.
// - Ảnh lấy từ Unsplash, tải lên Cloudinary vào thư mục fashion/demo (xóa cả thư mục khi chạy lại).
// - Đơn hàng đi qua đúng các hàm nghiệp vụ của backend (giỏ → đặt hàng → shop xác nhận → giao → đã giao → hoàn tất → đánh giá),
//   nên tồn kho, lượt bán, ví người bán, điểm đánh giá đều khớp như dùng thật.
import 'dotenv/config';
import bcrypt from 'bcrypt';
import { v2 as cloudinary } from 'cloudinary';
import type { Shop } from '@prisma/client';
import { prisma } from '../src/lib/prisma';
import '../src/lib/cloudinary'; // cấu hình Cloudinary từ .env
import { slugify, toSearchText } from '../src/lib/slug';
import { guessProvince } from '../src/lib/provinces';
import { signEvent, type ShippingEvent } from '../src/lib/shipping';
import * as cartService from '../src/modules/cart/cart.service';
import * as ordersService from '../src/modules/orders/orders.service';
import * as shopOrders from '../src/modules/orders/shop/shop-orders.service';
import { handleWebhook } from '../src/modules/shipping/shipping.service';
import * as reviewsService from '../src/modules/reviews/reviews.service';
import { BUYERS, CATEGORIES, COMMENTS, SHOPS, type CategoryKey } from './demo/demo-data';
import { createExtras, EXTRA_SHOP_NAMES, EXTRA_VOUCHER_CODES, SAMPLE_MARK } from './demo/extra';

const DEMO_DOMAIN = '@fmtlu.test';
const PASSWORD = 'Demo@2026';
const CLOUD_FOLDER = 'fashion/demo';
const ORDER_COUNT = 60;
const FAKE_UPLOAD = !!process.env.FAKE_UPLOAD; // chỉ dùng khi kiểm thử không có mạng: giữ nguyên link Unsplash

// Số ngẫu nhiên cố định (cùng kết quả mỗi lần chạy)
let seed = 2026;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const randInt = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const pick = <T>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];

const log = (msg: string) => console.log(`[seed-demo] ${msg}`);

// ---------------- Ảnh ----------------

const unsplash = (id: string, size: 'product' | 'cover' | 'logo') => {
  const dim = { product: 'w=900&h=1200', cover: 'w=1600&h=500', logo: 'w=400&h=400' }[size];
  return `https://images.unsplash.com/${id}?${dim}&fit=crop&q=80&fm=jpg`;
};

const uploaded = new Map<string, string | null>();
let failedImages = 0;

/** Tải ảnh Unsplash lên Cloudinary (Cloudinary tự lấy ảnh từ link). Lỗi: trả null, sản phẩm vẫn tạo với ảnh còn lại. */
async function upload(url: string, folder: string) {
  if (uploaded.has(url)) return uploaded.get(url)!;
  let result: string | null = url;
  if (process.env.SEED_FAIL_IMAGES?.split(',').some((id) => id && url.includes(id))) {
    // chỉ để kiểm thử nhánh ảnh lỗi
    failedImages++;
    console.warn(`  ! Không tải được ảnh ${url}: giả lập lỗi`);
    result = null;
  } else if (!FAKE_UPLOAD) {
    try {
      const res = await cloudinary.uploader.upload(url, { folder: `${CLOUD_FOLDER}/${folder}`, resource_type: 'image' });
      result = res.secure_url;
    } catch (err) {
      failedImages++;
      console.warn(`  ! Không tải được ảnh ${url}: ${(err as { message?: string }).message ?? err}`);
      result = null;
    }
  }
  uploaded.set(url, result);
  return result;
}

// ---------------- Xóa dữ liệu mẫu cũ ----------------

async function cleanup() {
  const users = await prisma.user.findMany({ where: { email: { endsWith: DEMO_DOMAIN } }, select: { id_user: true } });
  const userIds = users.map((u) => u.id_user);
  if (userIds.length === 0) {
    log('Chưa có dữ liệu mẫu cũ.');
  } else {
    const shops = await prisma.shop.findMany({ where: { id_user: { in: userIds } }, select: { id_shop: true } });
    const shopIds = shops.map((s) => s.id_shop);

    // Đơn liên quan: người mua là tài khoản mẫu, hoặc có đơn con của shop mẫu
    const orders = await prisma.order.findMany({
      where: { OR: [{ id_user: { in: userIds } }, { sub_orders: { some: { id_shop: { in: shopIds } } } }] },
      select: { id_order: true, id_user: true, order_code: true, sub_orders: { select: { id_sub_order: true, id_shop: true } } },
    });
    // Đơn của người thật vừa có shop mẫu vừa có shop thật: không tự xóa (sẽ mất đơn con của shop thật)
    const mixed = orders.filter(
      (o) => !userIds.includes(o.id_user) && o.sub_orders.some((s) => !shopIds.includes(s.id_shop)),
    );
    if (mixed.length > 0) {
      throw new Error(
        `Có ${mixed.length} đơn của tài khoản thật mua cả shop mẫu và shop thật (${mixed.map((o) => o.order_code).join(', ')}). ` +
          'Hãy xử lý các đơn này trước rồi chạy lại.',
      );
    }
    const orderIds = orders.map((o) => o.id_order);
    const subIds = orders.flatMap((o) => o.sub_orders.map((s) => s.id_sub_order));
    const productIds = (await prisma.product.findMany({ where: { id_shop: { in: shopIds } }, select: { id_product: true } })).map(
      (p) => p.id_product,
    );

    await prisma.$transaction(async (tx) => {
      // Trả lại lượt dùng của voucher không thuộc shop mẫu (vd voucher sàn) mà các đơn sắp xóa đã dùng
      const usages = await tx.voucherUsage.groupBy({
        by: ['id_voucher'],
        where: { id_order: { in: orderIds }, voucher: { OR: [{ id_shop: null }, { id_shop: { notIn: shopIds } }] } },
        _count: { _all: true },
      });
      for (const u of usages) {
        await tx.voucher.update({ where: { id_voucher: u.id_voucher }, data: { used_count: { decrement: u._count._all } } });
      }
      await tx.review.deleteMany({
        where: { OR: [{ id_user: { in: userIds } }, { id_shop: { in: shopIds } }, { item: { id_sub_order: { in: subIds } } }] },
      });
      await tx.ledgerEntry.deleteMany({ where: { OR: [{ id_shop: { in: shopIds } }, { id_sub_order: { in: subIds } }] } });
      await tx.withdrawal.deleteMany({ where: { id_shop: { in: shopIds } } });
      await tx.refund.deleteMany({ where: { id_sub_order: { in: subIds } } });
      await tx.payment.deleteMany({ where: { id_order: { in: orderIds } } });
      await tx.voucherUsage.deleteMany({ where: { OR: [{ id_order: { in: orderIds } }, { id_user: { in: userIds } }] } });
      await tx.subOrderItem.deleteMany({ where: { id_sub_order: { in: subIds } } });
      await tx.subOrder.deleteMany({ where: { id_sub_order: { in: subIds } } });
      await tx.order.deleteMany({ where: { id_order: { in: orderIds } } });
      await tx.cartItem.deleteMany({ where: { OR: [{ id_user: { in: userIds } }, { sku: { id_product: { in: productIds } } }] } });
      await tx.productShopCategory.deleteMany({ where: { id_product: { in: productIds } } });
      await tx.sku.deleteMany({ where: { id_product: { in: productIds } } });
      await tx.product.deleteMany({ where: { id_product: { in: productIds } } });
      await tx.shopCategory.deleteMany({ where: { id_shop: { in: shopIds } } });
      await tx.voucher.deleteMany({ where: { id_shop: { in: shopIds } } });
      await tx.voucher.deleteMany({ where: { scope: 'PLATFORM', code: { in: EXTRA_VOUCHER_CODES }, name: { endsWith: SAMPLE_MARK } } });
      await tx.shop.deleteMany({ where: { id_shop: { in: shopIds } } });
      await tx.user.deleteMany({ where: { id_user: { in: userIds } } });
    }, { timeout: 60_000 });
    log(`Đã xóa dữ liệu mẫu cũ: ${userIds.length} tài khoản, ${shopIds.length} shop, ${productIds.length} sản phẩm, ${orderIds.length} đơn.`);
  }

  if (!FAKE_UPLOAD) {
    // Xóa ảnh mẫu cũ trên Cloudinary (mỗi lần tối đa 1000 ảnh)
    for (let i = 0; i < 5; i++) {
      const res = await cloudinary.api.delete_resources_by_prefix(`${CLOUD_FOLDER}/`).catch((err) => {
        console.warn(`  ! Không xóa được ảnh mẫu cũ trên Cloudinary: ${err.message ?? err}`);
        return null;
      });
      if (!res || Object.keys(res.deleted ?? {}).length === 0 || !res.partial) break;
    }
  }
}

// Tên shop, đường dẫn shop, mã voucher của dữ liệu mẫu không được trùng dữ liệu thật đang có
async function checkConflicts() {
  const names = [...SHOPS.map((s) => s.shop_name), ...EXTRA_SHOP_NAMES];
  const slugs = names.map((n) => slugify(n));
  const codes = [...SHOPS.flatMap((s) => s.vouchers.map((v) => v.code)), ...EXTRA_VOUCHER_CODES];
  const [shops, vouchers] = await Promise.all([
    prisma.shop.findMany({ where: { OR: [{ shop_name: { in: names } }, { slug: { in: slugs } }] }, select: { shop_name: true } }),
    prisma.voucher.findMany({ where: { code: { in: codes } }, select: { code: true } }),
  ]);
  const problems = [
    ...shops.map((s) => `shop "${s.shop_name}"`),
    ...vouchers.map((v) => `voucher ${v.code}`),
  ];
  if (problems.length > 0) {
    throw new Error(`Dữ liệu mẫu trùng với dữ liệu đang có: ${problems.join(', ')}. Đổi tên trong prisma/demo/demo-data.ts rồi chạy lại.`);
  }
}

// ---------------- Loại mặt hàng ----------------

/** Tìm hoặc tạo loại mặt hàng 2 cấp; trả về id loại cấp cuối theo khóa */
async function ensureCategories() {
  const ids = {} as Record<CategoryKey, number>;
  for (const [key, [rootName, leafName]] of Object.entries(CATEGORIES) as [CategoryKey, readonly [string, string]][]) {
    const root =
      (await prisma.category.findFirst({ where: { category_name: rootName, id_categories_parent: null } })) ??
      (await prisma.category.create({ data: { category_name: rootName, level: 1, commission_rate: 5 } }));
    const leaf =
      (await prisma.category.findFirst({
        where: { category_name: leafName, id_categories_parent: root.id_category },
        include: { _count: { select: { children: true } } },
      })) ??
      (await prisma.category.create({
        data: { category_name: leafName, id_categories_parent: root.id_category, level: root.level + 1, commission_rate: 5 },
        include: { _count: { select: { children: true } } },
      }));
    if (leaf._count.children > 0) {
      throw new Error(`Loại mặt hàng "${rootName} > ${leafName}" đang có loại con, không gắn sản phẩm được. Hãy đổi tên trong demo-data.ts.`);
    }
    ids[key] = leaf.id_category;
  }
  return ids;
}

// ---------------- Shop, sản phẩm, voucher ----------------

// Thông số đóng gói theo loại mặt hàng (cân nặng gram, dài×rộng×cao cm, loại hàng)
const PACKING: Partial<Record<CategoryKey, { w: number; l: number; wd: number; h: number; type?: 'FRAGILE' | 'BULKY' }>> = {
  VAY: { w: 400, l: 30, wd: 25, h: 4 }, AO_NU: { w: 250, l: 28, wd: 22, h: 3 }, QUAN_NU: { w: 400, l: 30, wd: 25, h: 4 },
  KHOAC_NU: { w: 800, l: 35, wd: 28, h: 8, type: 'BULKY' }, AO_THUN: { w: 250, l: 28, wd: 22, h: 3 },
  SO_MI: { w: 300, l: 30, wd: 24, h: 3 }, QUAN_NAM: { w: 600, l: 32, wd: 26, h: 5 },
  KHOAC_NAM: { w: 900, l: 36, wd: 28, h: 9, type: 'BULKY' }, HOODIE: { w: 700, l: 34, wd: 28, h: 7, type: 'BULKY' },
  TUI: { w: 600, l: 32, wd: 25, h: 10, type: 'FRAGILE' }, DA_HOI: { w: 700, l: 35, wd: 28, h: 6 },
};

// Phương thức vận chuyển mặc định (giữ nguyên khi chạy lại; admin có thể sửa trong trang quản trị)
async function ensureShippingMethods() {
  const methods = [
    { code: 'STANDARD', name: 'Giao tiêu chuẩn', description: 'Giao trong 3-5 ngày', base_fee: 22000, base_weight_g: 1000, extra_fee_per_500g: 5000,
      fragile_surcharge: 5000, bulky_surcharge: 8000, max_weight_g: 20000, est_days_min: 3, est_days_max: 5, is_default: true, sort_order: 1 },
    { code: 'EXPRESS', name: 'Giao nhanh', description: 'Giao trong 1-2 ngày', base_fee: 38000, base_weight_g: 1000, extra_fee_per_500g: 8000,
      fragile_surcharge: 8000, bulky_surcharge: 12000, max_weight_g: 10000, est_days_min: 1, est_days_max: 2, is_default: false, sort_order: 2 },
  ];
  for (const m of methods) await prisma.shippingMethod.upsert({ where: { code: m.code }, update: {}, create: m });
}

async function createShops(categoryIds: Record<CategoryKey, number>, hash_password: string) {
  const now = Date.now();
  const result: { shop: Shop; products: number[] }[] = [];
  const categoryImages = new Map<CategoryKey, string>(); // ảnh đã tải được gần nhất theo loại, để mượn khi ảnh lỗi

  for (const [si, s] of SHOPS.entries()) {
    const [logo_url, cover_url] = await Promise.all([
      upload(unsplash(s.logo, 'logo'), `shops/${s.key}`),
      upload(unsplash(s.cover, 'cover'), `shops/${s.key}`),
    ]);
    const owner = await prisma.user.create({
      data: {
        fullname: s.owner, email: `seller-${s.key}${DEMO_DOMAIN}`, hash_password, phone_number: s.phone,
        role: 'SELLER', email_verified: true,
      },
    });
    const shop = await prisma.shop.create({
      data: {
        id_user: owner.id_user, shop_name: s.shop_name, slug: slugify(s.shop_name), description: s.description,
        address: s.address, province: guessProvince(s.address), phone_number: s.phone, status: 'ACTIVE', tax_code: s.tax_code,
        bank_name: s.bank[0], bank_account_number: s.bank[1], bank_account_name: s.bank[2],
        logo_url, cover_url,
        // Shop đầu tiên điền địa chỉ lấy hàng riêng (kho), các shop còn lại dùng địa chỉ shop
        ...(si === 0 && {
          pickup_contact_name: `Kho ${s.shop_name}`, pickup_phone: s.phone, pickup_address: s.address, pickup_province: guessProvince(s.address),
          pickup_note: 'Giao giờ hành chính, gọi trước khi đến lấy hàng',
        }),
        // Shop mẫu "tham gia" rải rác 2–8 tháng trước
        created_at: new Date(now - (60 + si * 20) * 86_400_000),
      },
    });
    const shopCats = [];
    for (const [i, name] of s.shopCategories.entries()) {
      shopCats.push(await prisma.shopCategory.create({ data: { id_shop: shop.id_shop, name, sort_order: i + 1 } }));
    }
    for (const v of s.vouchers) {
      await prisma.voucher.create({
        data: {
          scope: 'SHOP', id_shop: shop.id_shop, code: v.code, name: v.name, discount_type: v.type, discount_value: v.value,
          max_discount: v.max ?? null, min_order_value: v.min, usage_limit: v.limit,
          start_at: new Date(now - 86_400_000), end_at: new Date(now + 60 * 86_400_000),
        },
      });
    }

    const productIds: number[] = [];
    const shopFallback = [cover_url, logo_url].filter((x): x is string => !!x);
    let featuredOrder = 0;
    for (const [pi, p] of s.products.entries()) {
      const images = (await Promise.all(p.images.map((id) => upload(unsplash(id, 'product'), `products/${s.key}`)))).filter(
        (x): x is string => !!x,
      );
      // Sản phẩm phải có ít nhất 1 ảnh: ảnh nào tải lỗi hết thì mượn ảnh của sản phẩm cùng loại đã tải được, rồi tới ảnh shop
      if (images.length === 0) {
        const borrowed = categoryImages.get(p.category) ?? shopFallback[0];
        if (!borrowed) {
          console.warn(`  ! Bỏ qua "${p.name}": không có ảnh nào tải được`);
          continue;
        }
        console.warn(`  ! "${p.name}" không tải được ảnh riêng, dùng tạm ảnh khác`);
        images.push(borrowed);
      } else {
        categoryImages.set(p.category, images[0]);
      }
      const isClothes = p.sizes.includes('XL');
      const skus = p.colors.flatMap((color, ci) =>
        p.sizes.map((size, zi) => ({
          sku_code: `${s.key.slice(0, 4).toUpperCase()}${pi + 1}-${ci + 1}${zi + 1}`,
          color, size,
          price: p.price + (isClothes && size === 'XL' ? 20_000 : 0),
          stock: randInt(15, 40),
        })),
      );
      const prices = skus.map((k) => k.price);
      // Ngày đăng: 2 sản phẩm mỗi shop trong 7 ngày gần đây (badge "Mới"), còn lại 10–90 ngày trước
      const daysAgo = pi % 5 === 0 ? randInt(1, 6) : randInt(10, 90);
      const featured = [0, 1, 3].includes(pi);
      const product = await prisma.product.create({
        data: {
          id_shop: shop.id_shop, id_category: categoryIds[p.category], product_name: p.name, search_name: toSearchText(p.name),
          description:
            `${p.name}, chất liệu ${p.material.toLowerCase()}, kiểu dáng ${p.style.toLowerCase()}.\n` +
            `Màu: ${p.colors.join(', ')}. Cỡ: ${p.sizes.join(', ')}.\n` +
            'Ảnh minh họa dùng cho mục đích demo đồ án.',
          attributes: { 'Chất liệu': p.material, 'Kiểu dáng': p.style },
          ...(PACKING[p.category] && {
            weight_g: PACKING[p.category]!.w, length_cm: PACKING[p.category]!.l, width_cm: PACKING[p.category]!.wd,
            height_cm: PACKING[p.category]!.h, goods_type: PACKING[p.category]!.type ?? 'NORMAL',
          }),
          images, min_price: Math.min(...prices), max_price: Math.max(...prices),
          is_featured: featured, featured_order: featured ? ++featuredOrder : null,
          created_at: new Date(now - daysAgo * 86_400_000 - randInt(0, 86_000) * 1000),
          skus: { create: skus },
        },
      });
      if (p.shopCategory !== undefined) {
        await prisma.productShopCategory.create({
          data: { id_product: product.id_product, id_shop_category: shopCats[p.shopCategory].id_shop_category },
        });
      }
      productIds.push(product.id_product);
    }
    log(`Shop ${si + 1}/${SHOPS.length}: ${s.shop_name} (${productIds.length} sản phẩm)`);
    result.push({ shop, products: productIds });
  }
  return result;
}

async function createBuyers(hash_password: string) {
  const buyers = [];
  for (const b of BUYERS) {
    buyers.push(
      await prisma.user.create({
        data: {
          fullname: b.fullname, email: `khach-${b.key}${DEMO_DOMAIN}`, hash_password, phone_number: b.phone,
          role: 'CUSTOMER', email_verified: true,
        },
      }),
    );
  }
  return buyers;
}

// ---------------- Đơn hàng ----------------

/** Trạng thái đích của đơn thứ i: phần lớn hoàn tất, một ít để demo kênh người bán */
function targetStatus(i: number) {
  if (i < 45) return 'COMPLETED';
  if (i < 50) return 'PENDING';
  if (i < 54) return 'CONFIRMED';
  if (i < 57) return 'SHIPPING';
  return 'DELIVERED';
}

const RATING_POOL = [5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 4, 4, 4, 4, 4, 4, 3, 3, 2];

async function createOrders(shops: { shop: Shop; products: number[] }[], buyers: { id_user: number }[]) {
  const shopById = new Map(shops.map((s) => [s.shop.id_shop, s.shop]));
  let reviews = 0;

  for (let i = 0; i < ORDER_COUNT; i++) {
    const bi = i % buyers.length;
    const buyer = buyers[bi];
    const info = BUYERS[bi];

    // 1–2 shop, mỗi shop 1–2 sản phẩm, số lượng 1–2
    const chosenShops = new Set<number>();
    const shopCount = rand() < 0.3 ? 2 : 1;
    while (chosenShops.size < shopCount) chosenShops.add(Math.floor(rand() * shops.length));
    const cartIds = new Set<number>();
    for (const sIdx of chosenShops) {
      const lines = randInt(1, 2);
      for (let l = 0; l < lines; l++) {
        const id_product = pick(shops[sIdx].products);
        const skus = await prisma.sku.findMany({ where: { id_product, is_active: true, stock: { gte: 3 } }, select: { id_sku: true } });
        if (skus.length === 0) continue;
        const added = await cartService.addItem(buyer.id_user, { id_sku: pick(skus).id_sku, quantity: randInt(1, 2) });
        cartIds.add(added.item.id_cart_item);
      }
    }
    if (cartIds.size === 0) continue;

    const id_order = await ordersService.createOrder(buyer.id_user, {
      cart_item_ids: [...cartIds], voucher_codes: [],
      receiver_name: info.fullname, receiver_phone: info.phone, shipping_address: info.address, payment_method: 'COD',
    });
    const subs = await prisma.subOrder.findMany({
      where: { id_order },
      select: { id_sub_order: true, id_shop: true, items: { select: { id_sub_order_item: true } } },
    });

    const target = targetStatus(i);
    for (const sub of subs) {
      const shop = shopById.get(sub.id_shop)!;
      if (target === 'PENDING') continue;
      await shopOrders.confirm(shop, sub.id_sub_order);
      if (target === 'CONFIRMED') continue;
      const shipped = await shopOrders.ship(shop, sub.id_sub_order);
      if (target === 'SHIPPING') continue;
      const event: ShippingEvent = { tracking_code: shipped.tracking_code!, status: 'DELIVERED', timestamp: Date.now() };
      await handleWebhook(event, signEvent(event));
      if (target === 'DELIVERED') continue;
      await ordersService.completeByBuyer(buyer.id_user, sub.id_sub_order);

      // Khoảng 3/4 sản phẩm đã mua được đánh giá
      for (const it of sub.items) {
        if (rand() > 0.75) continue;
        const rating = pick(RATING_POOL);
        const comment = pick(COMMENTS[rating] ?? [null]) ?? undefined;
        await reviewsService.create(buyer.id_user, { id_sub_order_item: it.id_sub_order_item, rating, comment }, []);
        reviews++;
      }
    }
    if ((i + 1) % 10 === 0) log(`Đơn hàng ${i + 1}/${ORDER_COUNT}`);
  }
  return reviews;
}

// ---------------- Chạy ----------------

async function main() {
  if (!process.env.SHIPPING_WEBHOOK_SECRET) {
    throw new Error('Thiếu SHIPPING_WEBHOOK_SECRET trong .env (cần để giả lập đơn vị vận chuyển báo "đã giao").');
  }
  log('Bắt đầu. Bước tải ảnh lên Cloudinary có thể mất vài phút.');
  await cleanup();
  await checkConflicts();
  const categoryIds = await ensureCategories();
  await ensureShippingMethods();
  const hash_password = await bcrypt.hash(PASSWORD, 10);
  const shops = await createShops(categoryIds, hash_password);
  const buyers = await createBuyers(hash_password);
  const reviews = await createOrders(shops, buyers);
  const extra = await createExtras({ shops, buyers, hash_password, rand, pick, log });

  log('Xong.');
  console.log(`
  Shop:        ${shops.length}, sản phẩm: ${shops.reduce((n, s) => n + s.products.length, 0)} (có voucher, danh mục shop, sản phẩm nổi bật)
  Khách hàng:  ${buyers.length}
  Đơn hàng:    ${ORDER_COUNT} (45 hoàn tất, 5 chờ xác nhận, 4 đã xác nhận, 3 đang giao, 3 đã giao)
  Đánh giá:    ${reviews}
  Ảnh lỗi:     ${failedImages}

  Bổ sung:     ${extra.shops} shop chờ duyệt / từ chối / khóa, ${extra.products} sản phẩm bị cấm hoặc ẩn, ${extra.platformVouchers} voucher sàn,
               ${extra.orders} đơn (hủy, giao thất bại, dùng voucher, VNPay, hoàn tiền), ${extra.withdrawals} lệnh rút tiền, ${extra.hiddenReviews} đánh giá bị ẩn

  Mật khẩu mọi tài khoản mẫu: ${PASSWORD}
  Người bán:   ${SHOPS.map((s) => `seller-${s.key}${DEMO_DOMAIN}`).join(', ')}
  Khách hàng:  ${BUYERS.map((b) => `khach-${b.key}${DEMO_DOMAIN}`).join(', ')}
  Shop khác:   seller-choduyet1 / choduyet2 / tuchoi / bikhoa@fmtlu.test (cùng mật khẩu)
`);
}

main()
  .then(() => process.exit(0)) // hàng đợi BullMQ giữ kết nối Redis: thoát hẳn khi xong
  .catch((e) => {
    console.error('[seed-demo] Lỗi:', e instanceof Error && e.message ? e.message : e);
    process.exit(1);
  });
