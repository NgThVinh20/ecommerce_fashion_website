import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../middlewares/errorHandler';
import type { CreateShippingMethodInput, UpdateShippingMethodInput } from './shipping-methods.schema';

const order = [{ sort_order: 'asc' }, { id_shipping_method: 'asc' }] as const satisfies Prisma.ShippingMethodOrderByWithRelationInput[];

// Người mua: các phương thức đang bật
export const listActive = () => prisma.shippingMethod.findMany({ where: { is_active: true }, orderBy: [...order] });

// Admin: tất cả, kèm số đơn con đã dùng
export async function listAll() {
  const rows = await prisma.shippingMethod.findMany({
    orderBy: [...order],
    include: { _count: { select: { sub_orders: true } } },
  });
  return rows.map(({ _count, ...m }) => ({ ...m, used_count: _count.sub_orders }));
}

async function get(id: number) {
  const m = await prisma.shippingMethod.findUnique({ where: { id_shipping_method: id } });
  if (!m) throw new AppError(404, 'SHIPPING_METHOD_NOT_FOUND', 'Không tìm thấy phương thức vận chuyển');
  return m;
}

// Chỉ một phương thức mặc định, và mặc định phải đang bật
async function normalizeDefault(tx: Prisma.TransactionClient, keep?: number) {
  if (keep) {
    await tx.shippingMethod.updateMany({ where: { id_shipping_method: { not: keep }, is_default: true }, data: { is_default: false } });
    return;
  }
  const has = await tx.shippingMethod.findFirst({ where: { is_default: true, is_active: true } });
  if (!has) {
    const first = await tx.shippingMethod.findFirst({ where: { is_active: true }, orderBy: [...order] });
    if (first) await tx.shippingMethod.update({ where: { id_shipping_method: first.id_shipping_method }, data: { is_default: true } });
  }
}

export async function create(input: CreateShippingMethodInput) {
  const existed = await prisma.shippingMethod.findUnique({ where: { code: input.code } });
  if (existed) throw new AppError(409, 'SHIPPING_CODE_EXISTS', 'Mã phương thức đã tồn tại');
  return prisma.$transaction(async (tx) => {
    const m = await tx.shippingMethod.create({ data: { ...input, description: input.description ?? null, is_default: input.is_default && input.is_active } });
    await normalizeDefault(tx, m.is_default ? m.id_shipping_method : undefined);
    return tx.shippingMethod.findUniqueOrThrow({ where: { id_shipping_method: m.id_shipping_method } });
  });
}

export async function update(id: number, input: UpdateShippingMethodInput) {
  const cur = await get(id);
  const est_min = input.est_days_min ?? cur.est_days_min;
  const est_max = input.est_days_max ?? cur.est_days_max;
  if (est_min > est_max) throw new AppError(400, 'VALIDATION_ERROR', 'Số ngày giao tối đa phải ≥ tối thiểu');
  if ((input.base_weight_g ?? cur.base_weight_g) > (input.max_weight_g ?? cur.max_weight_g)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Cân nặng tối đa phải ≥ cân nặng của phí cơ bản');
  }
  if (Object.keys(input).length === 0) throw new AppError(400, 'VALIDATION_ERROR', 'Cần ít nhất một trường để cập nhật');

  return prisma.$transaction(async (tx) => {
    const active = input.is_active ?? cur.is_active;
    const wantDefault = input.is_default ?? cur.is_default;
    // Cần giữ ít nhất một phương thức đang bật nếu trước đó có
    if (cur.is_active && !active) {
      const others = await tx.shippingMethod.count({ where: { is_active: true, id_shipping_method: { not: id } } });
      if (others === 0) throw new AppError(422, 'LAST_ACTIVE_METHOD', 'Phải còn ít nhất một phương thức vận chuyển đang bật');
    }
    await tx.shippingMethod.update({
      where: { id_shipping_method: id },
      data: { ...input, is_default: active && wantDefault },
    });
    await normalizeDefault(tx, active && wantDefault ? id : undefined);
    return tx.shippingMethod.findUniqueOrThrow({ where: { id_shipping_method: id } });
  });
}

// Xóa được khi chưa có đơn nào dùng; đã dùng thì chỉ tắt
export async function remove(id: number) {
  const cur = await get(id);
  const used = await prisma.subOrder.count({ where: { id_shipping_method: id } });
  if (used > 0) throw new AppError(422, 'SHIPPING_METHOD_IN_USE', 'Phương thức đã có đơn hàng sử dụng, chỉ có thể tắt');
  if (cur.is_active) {
    const others = await prisma.shippingMethod.count({ where: { is_active: true, id_shipping_method: { not: id } } });
    if (others === 0) throw new AppError(422, 'LAST_ACTIVE_METHOD', 'Phải còn ít nhất một phương thức vận chuyển đang bật');
  }
  await prisma.$transaction(async (tx) => {
    await tx.shippingMethod.delete({ where: { id_shipping_method: id } });
    await normalizeDefault(tx);
  });
}
