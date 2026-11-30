// Trang shop công khai: chỉ shop ACTIVE, chỉ trả các trường được phép (không lộ mã số thuế, ngân hàng, số dư).
import { prisma } from '../../lib/prisma';
import { AppError } from '../../middlewares/errorHandler';

const publicShop = {
  id_shop: true, shop_name: true, slug: true, description: true, created_at: true,
} as const;

export async function getBySlug(slug: string) {
  const shop = await prisma.shop.findFirst({ where: { slug, status: 'ACTIVE' }, select: publicShop });
  if (!shop) throw new AppError(404, 'SHOP_NOT_FOUND', 'Không tìm thấy gian hàng');
  return shop;
}
