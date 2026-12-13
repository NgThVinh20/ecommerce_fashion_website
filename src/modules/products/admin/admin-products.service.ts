// Admin kiểm duyệt sản phẩm: xem danh sách, chi tiết, cấm và gỡ cấm.
import type { Prisma } from '@prisma/client';
import { prisma } from '../../../lib/prisma';
import { toSearchText } from '../../../lib/slug';
import { sendNotice } from '../../../lib/mailer';
import { AppError } from '../../../middlewares/errorHandler';
import { dateRangeWhere, shopTextWhere } from '../../../lib/filters';
import type { AdminListProductsQuery, AdminProductsByShopQuery } from './admin-products.schema';

const shopSelect = {
  select: { id_shop: true, shop_name: true, slug: true, user: { select: { fullname: true, email: true } } },
} as const;

// id danh mục đã chọn và mọi danh mục con (sản phẩm luôn gắn danh mục cấp cuối)
async function categoryWithDescendants(id: number): Promise<number[]> {
  const all = await prisma.category.findMany({ select: { id_category: true, id_categories_parent: true } });
  const ids = [id];
  for (let i = 0; i < ids.length; i++) {
    for (const c of all) if (c.id_categories_parent === ids[i]) ids.push(c.id_category);
  }
  return ids;
}

async function buildWhere(query: Pick<AdminListProductsQuery, 'status' | 'q' | 'shop_q' | 'category' | 'from' | 'to'> & { shop?: number }) {
  const { status, q, shop, shop_q, category, from, to } = query;
  const created_at = dateRangeWhere(from, to);
  const where: Prisma.ProductWhereInput = {
    ...(status && { status }),
    ...(shop && { id_shop: shop }),
    ...(shop_q && { shop: shopTextWhere(shop_q) }),
    ...(category && { id_category: { in: await categoryWithDescendants(category) } }),
    ...(created_at && { created_at }),
    ...(q && { search_name: { contains: toSearchText(q) } }),
  };
  return where;
}

export async function list(query: AdminListProductsQuery) {
  const { page, limit } = query;
  const where = await buildWhere(query);

  const [items, total] = await prisma.$transaction([
    prisma.product.findMany({
      where,
      orderBy: { created_at: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id_product: true, product_name: true, images: true, status: true, ban_reason: true,
        min_price: true, max_price: true, created_at: true,
        shop: { select: { id_shop: true, shop_name: true } },
      },
    }),
    prisma.product.count({ where }),
  ]);
  return { items, meta: { page, limit, total, total_pages: Math.ceil(total / limit) } };
}

/**
 * Gom sản phẩm theo shop: mỗi dòng là một shop kèm số sản phẩm theo trạng thái (đã áp bộ lọc).
 * Xếp shop có nhiều sản phẩm bị cấm lên trước (cần chú ý), rồi theo tên.
 */
export async function listByShop(query: AdminProductsByShopQuery) {
  const { page, limit } = query;
  const where = await buildWhere(query);
  const groups = await prisma.product.groupBy({ by: ['id_shop', 'status'], where, _count: { _all: true } });

  const byShop = new Map<number, { total: number; active: number; hidden: number; banned: number; deleted: number }>();
  for (const g of groups) {
    const row = byShop.get(g.id_shop) ?? { total: 0, active: 0, hidden: 0, banned: 0, deleted: 0 };
    row.total += g._count._all;
    row[g.status.toLowerCase() as 'active' | 'hidden' | 'banned' | 'deleted'] += g._count._all;
    byShop.set(g.id_shop, row);
  }

  const shops = await prisma.shop.findMany({
    where: { id_shop: { in: [...byShop.keys()] } },
    select: { id_shop: true, shop_name: true, slug: true, province: true, status: true },
  });
  const rows = shops
    .map((s) => ({ ...s, counts: byShop.get(s.id_shop)! }))
    .sort((a, b) => b.counts.banned - a.counts.banned || a.shop_name.localeCompare(b.shop_name, 'vi'));

  const total = rows.length;
  const items = rows.slice((page - 1) * limit, page * limit);
  return { items, meta: { page, limit, total, total_pages: Math.ceil(total / limit) } };
}

export async function getDetail(id_product: number) {
  const product = await prisma.product.findUnique({
    where: { id_product },
    include: {
      skus: { orderBy: [{ color: 'asc' }, { size: 'asc' }] },
      category: { select: { id_category: true, category_name: true } },
      shop: shopSelect,
    },
  });
  if (!product) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Không tìm thấy sản phẩm');
  return product;
}

// Cấm: chỉ áp dụng cho sản phẩm đang bán hoặc đang ẩn; bỏ luôn khỏi khối nổi bật
export async function ban(id_product: number, reason: string) {
  const product = await getDetail(id_product);
  const result = await prisma.product.updateMany({
    where: { id_product, status: { in: ['ACTIVE', 'HIDDEN'] } },
    data: { status: 'BANNED', ban_reason: reason, is_featured: false, featured_order: null },
  });
  if (result.count === 0) {
    throw new AppError(422, 'PRODUCT_NOT_BANNABLE', 'Chỉ cấm được sản phẩm đang bán hoặc đang ẩn');
  }

  sendNotice(product.shop.user, 'Sản phẩm của bạn đã bị gỡ khỏi sàn', [
    `Sản phẩm "${product.product_name}" của gian hàng "${product.shop.shop_name}" đã bị gỡ do vi phạm quy định.`,
    `Lý do: ${reason}`,
    'Bạn có thể sửa lại nội dung sản phẩm và liên hệ quản trị viên để được xem xét gỡ cấm.',
  ]);
  return getDetail(id_product);
}

// Gỡ cấm: sản phẩm về HIDDEN, người bán kiểm tra lại rồi tự bật hiện
export async function unban(id_product: number) {
  const product = await getDetail(id_product);
  const result = await prisma.product.updateMany({
    where: { id_product, status: 'BANNED' },
    data: { status: 'HIDDEN', ban_reason: null },
  });
  if (result.count === 0) throw new AppError(422, 'PRODUCT_NOT_BANNED', 'Sản phẩm không ở trạng thái bị cấm');

  sendNotice(product.shop.user, 'Sản phẩm của bạn đã được gỡ cấm', [
    `Sản phẩm "${product.product_name}" đã được gỡ cấm và đang ở trạng thái ẩn.`,
    'Vui lòng kiểm tra lại giá, tồn kho rồi bật hiển thị trong trang quản lý sản phẩm.',
  ]);
  return getDetail(id_product);
}
