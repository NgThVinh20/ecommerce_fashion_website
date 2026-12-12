// Đánh giá sản phẩm: người mua viết (đơn con đã hoàn tất), khách xem công khai.
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { deleteImages, uploadImages, type UploadedImage } from '../../lib/cloudinary';
import { AppError } from '../../middlewares/errorHandler';
import { publicWhere } from '../products/products.service';
import { lockProduct, maskName, recomputeProductRating } from './reviews.common';
import type { CreateReviewInput, MyReviewsQuery, ProductReviewsQuery } from './reviews.schema';

const meta = (page: number, limit: number, total: number) => ({
  page, limit, total, total_pages: Math.ceil(total / limit),
});

// ===================== Người mua =====================

/**
 * Viết đánh giá cho một dòng hàng.
 * - Dòng hàng phải thuộc đơn của chính người mua (không thì 404, chống IDOR) và đơn con đã COMPLETED.
 * - Mỗi dòng hàng 1 đánh giá: kiểm tra trước để khỏi tải ảnh thừa; unique trong CSDL là chốt chặn cuối.
 * - Kiểm tra xong mới tải ảnh; lưu lỗi thì xóa ảnh vừa tải.
 */
export async function create(id_user: number, input: CreateReviewInput, files: Express.Multer.File[]) {
  const item = await prisma.subOrderItem.findFirst({
    where: { id_sub_order_item: input.id_sub_order_item, sub_order: { order: { id_user } } },
    select: {
      id_sub_order_item: true, id_product: true, size: true, color: true,
      sub_order: { select: { status: true, id_shop: true } },
      review: { select: { id_review: true } },
    },
  });
  if (!item) throw new AppError(404, 'ORDER_ITEM_NOT_FOUND', 'Không tìm thấy sản phẩm trong đơn hàng của bạn');
  if (item.sub_order.status !== 'COMPLETED') {
    throw new AppError(422, 'ORDER_NOT_COMPLETED', 'Chỉ đánh giá được sản phẩm trong đơn đã hoàn tất');
  }
  if (item.review) throw new AppError(409, 'REVIEW_EXISTS', 'Bạn đã đánh giá sản phẩm này trong đơn hàng');

  const uploaded: UploadedImage[] = files.length > 0 ? await uploadImages(files, 'reviews') : [];
  try {
    return await prisma.$transaction(async (tx) => {
      await lockProduct(tx, item.id_product);
      const review = await tx.review.create({
        data: {
          id_sub_order_item: item.id_sub_order_item,
          id_product: item.id_product,
          id_shop: item.sub_order.id_shop,
          id_user,
          rating: input.rating,
          comment: input.comment,
          images: uploaded.map((i) => i.url),
          size: item.size,
          color: item.color,
        },
        select: reviewSelect,
      });
      await recomputeProductRating(tx, item.id_product);
      return review;
    });
  } catch (err) {
    await deleteImages(uploaded.map((i) => i.public_id));
    // Hai tab cùng gửi đánh giá cho một dòng hàng
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError(409, 'REVIEW_EXISTS', 'Bạn đã đánh giá sản phẩm này trong đơn hàng');
    }
    throw err;
  }
}

const reviewSelect = {
  id_review: true, id_sub_order_item: true, rating: true, comment: true, images: true,
  size: true, color: true, status: true, hidden_reason: true, created_at: true,
  product: { select: { id_product: true, product_name: true, images: true } },
} satisfies Prisma.ReviewSelect;

const withCover = <T extends { product: { images: string[] } }>({ product: { images, ...product }, ...r }: T) => ({
  ...r,
  product: { ...product, image: images[0] ?? null },
});

/** Dòng hàng chờ đánh giá: thuộc đơn con đã hoàn tất, chưa có đánh giá (mới hoàn tất trước) */
export async function listPending(id_user: number, query: MyReviewsQuery) {
  const where: Prisma.SubOrderItemWhereInput = {
    review: null,
    sub_order: { status: 'COMPLETED', order: { id_user } },
  };
  const [items, total] = await prisma.$transaction([
    prisma.subOrderItem.findMany({
      where,
      orderBy: [{ sub_order: { completed_at: 'desc' } }, { id_sub_order_item: 'asc' }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      select: {
        id_sub_order_item: true, id_product: true, product_name: true, image_url: true,
        size: true, color: true, quantity: true, unit_price: true,
        sub_order: {
          select: {
            id_sub_order: true, sub_order_code: true, completed_at: true,
            shop: { select: { shop_name: true, slug: true } },
          },
        },
      },
    }),
    prisma.subOrderItem.count({ where }),
  ]);
  return { items, meta: meta(query.page, query.limit, total) };
}

/** Đánh giá của tôi (kể cả đánh giá bị ẩn, kèm lý do) */
export async function listMine(id_user: number, query: MyReviewsQuery) {
  const where: Prisma.ReviewWhereInput = { id_user };
  const [items, total] = await prisma.$transaction([
    prisma.review.findMany({
      where,
      orderBy: { created_at: 'desc' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      select: reviewSelect,
    }),
    prisma.review.count({ where }),
  ]);
  return { items: items.map(withCover), meta: meta(query.page, query.limit, total) };
}

// ===================== Công khai =====================

/**
 * Đánh giá đang hiện của một sản phẩm đang bán, kèm tóm tắt:
 * điểm trung bình, số đánh giá, số đánh giá theo từng mức sao, số đánh giá có ảnh.
 */
export async function listByProduct(id_product: number, query: ProductReviewsQuery) {
  const product = await prisma.product.findFirst({
    where: { id_product, ...publicWhere },
    select: { rating_avg: true, rating_count: true },
  });
  if (!product) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Không tìm thấy sản phẩm');

  const visible: Prisma.ReviewWhereInput = { id_product, status: 'VISIBLE' };
  const where: Prisma.ReviewWhereInput = {
    ...visible,
    ...(query.rating && { rating: query.rating }),
    ...(query.has_images === 'true' && { images: { isEmpty: false } }),
  };

  const [items, total, byRating, withImages] = await prisma.$transaction([
    prisma.review.findMany({
      where,
      orderBy: { created_at: 'desc' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      select: {
        id_review: true, rating: true, comment: true, images: true, size: true, color: true, created_at: true,
        user: { select: { fullname: true } },
      },
    }),
    prisma.review.count({ where }),
    prisma.review.groupBy({ by: ['rating'], where: visible, orderBy: { rating: 'asc' }, _count: { _all: true } }),
    prisma.review.count({ where: { ...visible, images: { isEmpty: false } } }),
  ]);

  const breakdown: Record<string, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const row of byRating) {
    breakdown[row.rating] = (row._count as { _all: number })._all;
  }

  return {
    items: items.map(({ user, ...r }) => ({ ...r, reviewer: maskName(user.fullname) })),
    meta: meta(query.page, query.limit, total),
    summary: {
      rating_avg: product.rating_avg,
      rating_count: product.rating_count,
      breakdown,
      with_images: withImages,
    },
  };
}
