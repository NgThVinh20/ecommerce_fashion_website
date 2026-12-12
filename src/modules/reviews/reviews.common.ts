// Phần dùng chung của đánh giá: tính lại điểm sản phẩm, che tên người đánh giá.
import type { Prisma } from '@prisma/client';

type Tx = Prisma.TransactionClient;

/**
 * Khóa dòng sản phẩm trước khi thêm / ẩn / hiện đánh giá.
 * Hai đánh giá cùng một sản phẩm chạy lần lượt, nên lần tính lại điểm sau luôn thấy đánh giá của lần trước.
 */
export async function lockProduct(tx: Tx, id_product: number) {
  await tx.$queryRaw`SELECT 1 FROM products WHERE id_product = ${id_product} FOR UPDATE`;
}

/** Tính lại điểm trung bình và số đánh giá (chỉ đánh giá đang hiện) rồi lưu vào products. */
export async function recomputeProductRating(tx: Tx, id_product: number) {
  await tx.$executeRaw`
    UPDATE products p
    SET rating_count = s.cnt,
        rating_avg   = COALESCE(s.avg, 0)
    FROM (
      SELECT COUNT(*)::int AS cnt, ROUND(AVG(rating)::numeric, 2) AS avg
      FROM reviews
      WHERE id_product = ${id_product} AND status = 'VISIBLE'
    ) s
    WHERE p.id_product = ${id_product}`;
}

/** Che tên người đánh giá: "Nguyễn Văn Vinh" → "N***h" */
export function maskName(fullname: string) {
  const name = fullname.trim();
  if (name.length <= 1) return `${name}***`;
  return `${name[0]}***${name[name.length - 1]}`;
}
