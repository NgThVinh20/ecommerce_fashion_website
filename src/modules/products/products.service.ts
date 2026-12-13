// Sản phẩm công khai cho khách
import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { toSearchText } from '../../lib/slug';
import { AppError } from '../../middlewares/errorHandler';
import * as shopService from '../shops/shops.service';
import * as shopCategoryService from '../categories/shop/shop-categories.service';
import type { ProductSort, SearchProductsQuery, ShopProductsQuery } from './products.schema';

const MAX_FEATURED = 10;

// Loại mặt hàng 

type CategoryLite = { id_category: number; category_name: string; id_categories_parent: number | null };

// đọc toàn bộ bảng danh mục => tạo map để tra cứu nhanh
async function loadCategories(): Promise<Map<number, CategoryLite>> {
  const all = await prisma.category.findMany({
    select: { id_category: true, category_name: true, id_categories_parent: true },
  });
  return new Map(all.map((c) => [c.id_category, c]));
}

// id của danh mục được chọn + id các danh mục con
async function categoryWithDescendants(id_category: number): Promise<number[]> {
  const map = await loadCategories();
  if (!map.has(id_category)) throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Không tìm thấy loại mặt hàng');
  const ids = [id_category];
  for (let i = 0; i < ids.length; i++) {
    for (const c of map.values()) {
      if (c.id_categories_parent === ids[i]) ids.push(c.id_category);
    }
  }
  return ids;
}

// breadcumb
async function categoryPath(id_category: number) {
  const map = await loadCategories();
  const path: { id_category: number; category_name: string }[] = [];
  let current = map.get(id_category);
  while (current) {
    path.unshift({ id_category: current.id_category, category_name: current.category_name });
    current = current.id_categories_parent ? map.get(current.id_categories_parent) : undefined;
  }
  return path;
}


//Điều kiện và trường trả về dùng chung 

// Khách chỉ thấy sản phẩm đang hoạt động và còn ít nhất một biến thể đang bán
export const publicWhere: Prisma.ProductWhereInput = {
  status: 'ACTIVE',
  min_price: { not: null },
  shop: { status: 'ACTIVE' },
};

const publicShopSelect = { id_shop: true, shop_name: true, slug: true, province: true } as const;

// Trường cho lưới sản phẩm (danh sách)
const listSelect = {
  id_product: true, product_name: true, images: true, min_price: true, max_price: true,
  sold_count: true, is_featured: true, created_at: true, rating_avg: true, rating_count: true,
  shop: { select: publicShopSelect },
} satisfies Prisma.ProductSelect;

// Trường cho trang chi tiết
const detailSelect = {
  id_product: true, product_name: true, description: true, attributes: true, images: true,
  min_price: true, max_price: true, sold_count: true, created_at: true, rating_avg: true, rating_count: true,
  category: { select: { id_category: true, category_name: true } },
  shop: { select: { ...publicShopSelect, description: true, logo_url: true } },
  skus: {
    select: { id_sku: true, size: true, color: true, price: true, stock: true, image_url: true, is_active: true },
    orderBy: [{ color: 'asc' }, { size: 'asc' }],
  },
} satisfies Prisma.ProductSelect;

const orderBy: Record<ProductSort, Prisma.ProductOrderByWithRelationInput[]> = {
  newest: [{ created_at: 'desc' }],
  best_selling: [{ sold_count: 'desc' }, { created_at: 'desc' }],
  price_asc: [{ min_price: 'asc' }, { created_at: 'desc' }],
  price_desc: [{ max_price: 'desc' }, { created_at: 'desc' }],
};

// Trong danh sách chỉ trả ảnh đại diện
const toListItem = ({ images, ...p }: { images: string[] } & Record<string, unknown>) => ({ ...p, image: images[0] ?? null });

// Xây điều kiện lọc từ query; dùng chung cho toàn sàn và trang shop
async function buildWhere(query: ShopProductsQuery, id_shop?: number, province?: string): Promise<Prisma.ProductWhereInput> {
  const { q, category, min_price, max_price, min_rating } = query;
  return {
    ...publicWhere,
    ...(province && { shop: { status: 'ACTIVE' as const, province } }),
    ...(id_shop !== undefined && { id_shop }),
    ...(q && { search_name: { contains: toSearchText(q) } }),
    ...(category && { id_category: { in: await categoryWithDescendants(category) } }),
    // Khoảng giá của sản phẩm [min_price, max_price] giao với khoảng khách chọn
    ...(min_price !== undefined && { max_price: { gte: min_price } }),
    ...(max_price !== undefined && { min_price: { lte: max_price } }),
    // Có ít nhất 1 đánh giá và điểm trung bình đạt mức yêu cầu
    ...(min_rating !== undefined && { rating_count: { gt: 0 }, rating_avg: { gte: min_rating } }),
  };
}
// phân trang
async function paginate(where: Prisma.ProductWhereInput, query: ShopProductsQuery) {
  const { sort, page, limit } = query;
  const [items, total] = await prisma.$transaction([
    prisma.product.findMany({ where, orderBy: orderBy[sort], skip: (page - 1) * limit, take: limit, select: listSelect }),
    prisma.product.count({ where }),
  ]);
  return { items: items.map(toListItem), meta: { page, limit, total, total_pages: Math.ceil(total / limit) } };
}




export async function search(query: SearchProductsQuery) {
  const { shop, province, ...rest } = query;
  return paginate(await buildWhere(rest, shop, province), rest);
}


export async function getDetail(id_product: number) {
  const product = await prisma.product.findFirst({
    where: { id_product, ...publicWhere },
    select: detailSelect,
  });
  if (!product) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Không tìm thấy sản phẩm');

  return {
    ...product,
    category: { ...product.category, path: await categoryPath(product.category.id_category) },
  };
}


export async function listByShop(slug: string, query: ShopProductsQuery) {
  const shop = await shopService.getBySlug(slug); // 404 SHOP_NOT_FOUND nếu không tồn tại / không ACTIVE
  const where = await buildWhere(query, shop.id_shop);

  // Lọc theo danh mục shop (tab trên trang shop): danh mục phải thuộc shop và đang hiện
  if (query.shop_category) {
    await shopCategoryService.ensureVisibleInShop(shop.id_shop, query.shop_category);
    where.shop_categories = { some: { id_shop_category: query.shop_category } };
  }
  return paginate(where, query);
}


export async function listFeaturedByShop(slug: string) {
  const shop = await shopService.getBySlug(slug);
  const items = await prisma.product.findMany({
    where: { ...publicWhere, id_shop: shop.id_shop, is_featured: true },
    orderBy: [{ featured_order: { sort: 'asc', nulls: 'last' } }, { created_at: 'desc' }],
    take: MAX_FEATURED,
    select: listSelect,
  });
  return items.map(toListItem);
}
