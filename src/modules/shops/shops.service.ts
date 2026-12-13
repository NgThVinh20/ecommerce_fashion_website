// Trang shop công khai: chỉ shop ACTIVE, chỉ trả các trường được phép (không lộ mã số thuế, ngân hàng, số dư).
import type { Prisma } from '@prisma/client';
import { shopTextWhere } from '../../lib/filters';
import { PROVINCES } from '../../lib/provinces';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../middlewares/errorHandler';
import type { SearchShopsQuery } from './shops.schema';

const publicShop = {
  id_shop: true, shop_name: true, slug: true, description: true, created_at: true,
  logo_url: true, cover_url: true, province: true,
} as const;

export async function getBySlug(slug: string) {
  const shop = await prisma.shop.findFirst({ where: { slug, status: 'ACTIVE' }, select: publicShop });
  if (!shop) throw new AppError(404, 'SHOP_NOT_FOUND', 'Không tìm thấy gian hàng');
  return shop;
}

/**
 * Trang shop: thông tin công khai + số liệu thật của shop
 * (số sản phẩm đang bán, tổng lượt bán, điểm đánh giá trung bình và số đánh giá đang hiện).
 */
export async function getProfile(slug: string) {
  const shop = await getBySlug(slug);
  const [products, reviews] = await prisma.$transaction([
    prisma.product.aggregate({
      // Cùng điều kiện "đang bán" với danh sách sản phẩm công khai
      where: { id_shop: shop.id_shop, status: 'ACTIVE', min_price: { not: null } },
      _count: { _all: true },
      _sum: { sold_count: true },
    }),
    prisma.review.aggregate({
      where: { id_shop: shop.id_shop, status: 'VISIBLE' },
      _count: { _all: true },
      _avg: { rating: true },
    }),
  ]);
  return {
    ...shop,
    stats: {
      product_count: products._count._all,
      total_sold: products._sum.sold_count ?? 0,
      rating_avg: reviews._avg.rating === null ? 0 : Math.round(reviews._avg.rating * 100) / 100,
      rating_count: reviews._count._all,
    },
  };
}

/**
 * Tìm shop đang hoạt động theo tên (không phân biệt hoa thường, gõ không dấu vẫn khớp) và tỉnh/thành.
 * Mỗi shop kèm số sản phẩm đang bán và điểm đánh giá trung bình để hiện trên thẻ shop.
 */
export async function search(query: SearchShopsQuery) {
  const { q, province, page, limit } = query;
  const where: Prisma.ShopWhereInput = {
    status: 'ACTIVE',
    ...(province && { province }),
    ...(q && shopTextWhere(q)),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.shop.findMany({
      where,
      orderBy: [{ shop_name: 'asc' }, { id_shop: 'asc' }],
      skip: (page - 1) * limit,
      take: limit,
      select: { id_shop: true, shop_name: true, slug: true, description: true, logo_url: true, province: true, created_at: true },
    }),
    prisma.shop.count({ where }),
  ]);

  const ids = rows.map((s) => s.id_shop);
  const [products, ratings] = await Promise.all([
    prisma.product.groupBy({
      by: ['id_shop'],
      where: { id_shop: { in: ids }, status: 'ACTIVE', min_price: { not: null } },
      _count: { _all: true },
      _sum: { sold_count: true },
    }),
    prisma.review.groupBy({ by: ['id_shop'], where: { id_shop: { in: ids }, status: 'VISIBLE' }, _count: { _all: true }, _avg: { rating: true } }),
  ]);
  const pMap = new Map(products.map((p) => [p.id_shop, p]));
  const rMap = new Map(ratings.map((r) => [r.id_shop, r]));

  const items = rows.map((s) => ({
    ...s,
    stats: {
      product_count: pMap.get(s.id_shop)?._count._all ?? 0,
      total_sold: pMap.get(s.id_shop)?._sum.sold_count ?? 0,
      rating_avg: Math.round((rMap.get(s.id_shop)?._avg.rating ?? 0) * 100) / 100,
      rating_count: rMap.get(s.id_shop)?._count._all ?? 0,
    },
  }));
  return { items, meta: { page, limit, total, total_pages: Math.ceil(total / limit) } };
}

/** Các tỉnh/thành kèm số shop đang hoạt động (cho bộ lọc của khách và form đăng ký shop). */
export async function listProvinces() {
  const rows = await prisma.shop.groupBy({ by: ['province'], where: { status: 'ACTIVE', province: { not: null } }, _count: { _all: true } });
  const count = new Map(rows.map((r) => [r.province as string, r._count._all]));
  return PROVINCES.map((province) => ({ province, shop_count: count.get(province) ?? 0 }));
}
