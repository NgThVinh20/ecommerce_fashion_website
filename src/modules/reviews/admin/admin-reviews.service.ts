// Admin: xem mọi đánh giá, ẩn đánh giá vi phạm (bắt buộc lý do) hoặc hiện lại.
import type { Prisma, ReviewStatus } from '@prisma/client';
import { prisma } from '../../../lib/prisma';
import { dateRangeWhere, shopTextWhere } from '../../../lib/filters';
import { toSearchText } from '../../../lib/slug';
import { AppError } from '../../../middlewares/errorHandler';
import { lockProduct, recomputeProductRating } from '../reviews.common';
import type { AdminListReviewsQuery } from '../reviews.schema';

const adminSelect = {
  id_review: true, id_sub_order_item: true, rating: true, comment: true, images: true, size: true, color: true,
  status: true, hidden_reason: true, hidden_at: true, created_at: true,
  product: { select: { id_product: true, product_name: true } },
  shop: { select: { id_shop: true, shop_name: true, slug: true } },
  user: { select: { id_user: true, fullname: true, email: true } },
} satisfies Prisma.ReviewSelect;

export async function list(query: AdminListReviewsQuery) {
  const { status, rating, q, shop, shop_q, from, to, page, limit } = query;
  const created_at = dateRangeWhere(from, to);
  const where: Prisma.ReviewWhereInput = {
    ...(status && { status }),
    ...(rating && { rating }),
    ...(shop && { id_shop: shop }),
    ...(shop_q && { shop: shopTextWhere(shop_q) }),
    ...(created_at && { created_at }),
    ...(q && { product: { search_name: { contains: toSearchText(q) } } }),
  };
  const [items, total] = await prisma.$transaction([
    prisma.review.findMany({
      where, orderBy: { created_at: 'desc' }, skip: (page - 1) * limit, take: limit, select: adminSelect,
    }),
    prisma.review.count({ where }),
  ]);
  return { items, meta: { page, limit, total, total_pages: Math.ceil(total / limit) } };
}

/**
 * Đổi trạng thái hiện / ẩn rồi tính lại điểm sản phẩm, trong một transaction.
 * Cập nhật có điều kiện theo trạng thái cũ: hai admin bấm cùng lúc thì chỉ một người thành công.
 */
async function changeStatus(id_review: number, from: ReviewStatus, data: Prisma.ReviewUpdateManyMutationInput) {
  const review = await prisma.review.findUnique({ where: { id_review }, select: { id_product: true } });
  if (!review) throw new AppError(404, 'REVIEW_NOT_FOUND', 'Không tìm thấy đánh giá');

  return prisma.$transaction(async (tx) => {
    await lockProduct(tx, review.id_product);
    const result = await tx.review.updateMany({ where: { id_review, status: from }, data });
    if (result.count === 0) {
      throw from === 'VISIBLE'
        ? new AppError(422, 'REVIEW_NOT_VISIBLE', 'Đánh giá không ở trạng thái đang hiện')
        : new AppError(422, 'REVIEW_NOT_HIDDEN', 'Đánh giá không ở trạng thái bị ẩn');
    }
    await recomputeProductRating(tx, review.id_product);
    return tx.review.findUniqueOrThrow({ where: { id_review }, select: adminSelect });
  });
}

export function hide(id_review: number, reason: string) {
  return changeStatus(id_review, 'VISIBLE', { status: 'HIDDEN', hidden_reason: reason, hidden_at: new Date() });
}

export function unhide(id_review: number) {
  return changeStatus(id_review, 'HIDDEN', { status: 'VISIBLE', hidden_reason: null, hidden_at: null });
}
