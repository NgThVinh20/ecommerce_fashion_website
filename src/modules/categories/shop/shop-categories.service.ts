// Danh mục shop: người bán quản lý danh mục của shop mình, khách xem các danh mục đang hiện trên trang shop.
// Xóa danh mục chỉ xóa liên kết với sản phẩm (onDelete Cascade ở bảng trung gian), sản phẩm giữ nguyên.
import type { Shop } from '@prisma/client';
import { prisma } from '../../../lib/prisma';
import { AppError } from '../../../middlewares/errorHandler';
import * as shopService from '../../shops/shops.service';
import { MAX_SHOP_CATEGORIES, type CreateShopCategoryInput, type UpdateShopCategoryInput } from './shop-categories.schema';

const categorySelect = {
  id_shop_category: true, name: true, sort_order: true, is_visible: true, created_at: true, updated_at: true,
} as const;

// ---------------- Hàm phụ ----------------

// Danh mục phải thuộc shop đang đăng nhập (chống IDOR): không thuộc thì báo như không tồn tại
async function findOwn(shop: Shop, id_shop_category: number) {
  const category = await prisma.shopCategory.findFirst({
    where: { id_shop_category, id_shop: shop.id_shop },
    select: categorySelect,
  });
  if (!category) throw new AppError(404, 'SHOP_CATEGORY_NOT_FOUND', 'Không tìm thấy danh mục của shop');
  return category;
}

// Không trùng tên trong cùng shop, không phân biệt hoa thường ("Sale" trùng "sale")
async function ensureNameFree(shop: Shop, name: string, exceptId?: number) {
  const existed = await prisma.shopCategory.findFirst({
    where: {
      id_shop: shop.id_shop,
      name: { equals: name, mode: 'insensitive' },
      ...(exceptId !== undefined && { NOT: { id_shop_category: exceptId } }),
    },
    select: { id_shop_category: true },
  });
  if (existed) throw new AppError(409, 'SHOP_CATEGORY_EXISTS', 'Shop đã có danh mục cùng tên');
}

// ---------------- Người bán ----------------

// GET /seller/shop-categories: kèm số sản phẩm (không tính sản phẩm đã xóa)
export async function listOwn(shop: Shop) {
  const rows = await prisma.shopCategory.findMany({
    where: { id_shop: shop.id_shop },
    orderBy: [{ sort_order: 'asc' }, { id_shop_category: 'asc' }],
    select: {
      ...categorySelect,
      _count: { select: { products: { where: { product: { status: { not: 'DELETED' } } } } } },
    },
  });
  return rows.map(({ _count, ...c }) => ({ ...c, product_count: _count.products }));
}

// POST /seller/shop-categories: thêm vào cuối danh sách
export async function create(shop: Shop, input: CreateShopCategoryInput) {
  const total = await prisma.shopCategory.count({ where: { id_shop: shop.id_shop } });
  if (total >= MAX_SHOP_CATEGORIES) {
    throw new AppError(422, 'SHOP_CATEGORY_LIMIT', `Mỗi shop tối đa ${MAX_SHOP_CATEGORIES} danh mục`);
  }
  await ensureNameFree(shop, input.name);

  const last = await prisma.shopCategory.aggregate({ where: { id_shop: shop.id_shop }, _max: { sort_order: true } });
  return prisma.shopCategory.create({
    data: { ...input, id_shop: shop.id_shop, sort_order: (last._max.sort_order ?? -1) + 1 },
    select: categorySelect,
  });
}

// PATCH /seller/shop-categories/:id
export async function update(shop: Shop, id: number, input: UpdateShopCategoryInput) {
  await findOwn(shop, id);
  if (input.name !== undefined) await ensureNameFree(shop, input.name, id);
  return prisma.shopCategory.update({ where: { id_shop_category: id }, data: input, select: categorySelect });
}

// DELETE /seller/shop-categories/:id: sản phẩm không bị xóa, chỉ bị gỡ khỏi danh mục
export async function remove(shop: Shop, id: number) {
  await findOwn(shop, id);
  await prisma.shopCategory.delete({ where: { id_shop_category: id } });
}

// PATCH /seller/shop-categories/reorder: phải gửi đủ và đúng id các danh mục của shop
export async function reorder(shop: Shop, ids: number[]) {
  const own = await prisma.shopCategory.findMany({ where: { id_shop: shop.id_shop }, select: { id_shop_category: true } });
  const ownIds = new Set(own.map((c) => c.id_shop_category));
  if (ids.length !== ownIds.size || ids.some((id) => !ownIds.has(id))) {
    throw new AppError(400, 'INVALID_ORDER', 'Danh sách phải gồm đủ và đúng các danh mục của shop');
  }

  await prisma.$transaction(
    ids.map((id, index) => prisma.shopCategory.update({ where: { id_shop_category: id }, data: { sort_order: index } })),
  );
  return listOwn(shop);
}

// GET /seller/shop-categories/:id/products: sản phẩm đang nằm trong danh mục (để người bán gỡ bớt)
export async function listProducts(shop: Shop, id: number) {
  await findOwn(shop, id);
  const rows = await prisma.productShopCategory.findMany({
    where: { id_shop_category: id, product: { status: { not: 'DELETED' } } },
    orderBy: { created_at: 'desc' },
    select: {
      product: { select: { id_product: true, product_name: true, images: true, status: true, min_price: true, max_price: true } },
    },
  });
  return rows.map(({ product: { images, ...p } }) => ({ ...p, image: images[0] ?? null }));
}

// POST /seller/shop-categories/:id/products: gắn sản phẩm, bỏ qua sản phẩm đã gắn sẵn
export async function addProducts(shop: Shop, id: number, productIds: number[]) {
  await findOwn(shop, id);
  const valid = await prisma.product.count({
    where: { id_product: { in: productIds }, id_shop: shop.id_shop, status: { not: 'DELETED' } },
  });
  if (valid !== productIds.length) {
    throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Có sản phẩm không tồn tại hoặc không thuộc shop');
  }

  const result = await prisma.productShopCategory.createMany({
    data: productIds.map((id_product) => ({ id_product, id_shop_category: id })),
    skipDuplicates: true,
  });
  return { added: result.count };
}

// DELETE /seller/shop-categories/:id/products: gỡ sản phẩm khỏi danh mục
export async function removeProducts(shop: Shop, id: number, productIds: number[]) {
  await findOwn(shop, id);
  const result = await prisma.productShopCategory.deleteMany({
    where: { id_shop_category: id, id_product: { in: productIds } },
  });
  return { removed: result.count };
}

// ---------------- Công khai ----------------

// GET /shops/:slug/categories: các tab danh mục đang hiện, kèm số sản phẩm khách xem được
export async function listPublic(slug: string) {
  const shop = await shopService.getBySlug(slug); // 404 SHOP_NOT_FOUND nếu không tồn tại / không ACTIVE
  const rows = await prisma.shopCategory.findMany({
    where: { id_shop: shop.id_shop, is_visible: true },
    orderBy: [{ sort_order: 'asc' }, { id_shop_category: 'asc' }],
    select: {
      id_shop_category: true,
      name: true,
      _count: { select: { products: { where: { product: { status: 'ACTIVE', min_price: { not: null } } } } } },
    },
  });
  return rows.map(({ _count, ...c }) => ({ ...c, product_count: _count.products }));
}

// Dùng cho GET /shops/:slug/products?shop_category=: danh mục phải thuộc shop và đang hiện
export async function ensureVisibleInShop(id_shop: number, id_shop_category: number) {
  const category = await prisma.shopCategory.findFirst({
    where: { id_shop_category, id_shop, is_visible: true },
    select: { id_shop_category: true },
  });
  if (!category) throw new AppError(404, 'SHOP_CATEGORY_NOT_FOUND', 'Không tìm thấy danh mục của shop');
}
