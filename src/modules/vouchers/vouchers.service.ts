// Quản lý voucher (người bán: voucher của shop mình; admin: voucher sàn) và danh sách voucher công khai.
// Người bán và admin dùng chung các hàm, khác nhau ở "chủ sở hữu" (owner) do route truyền vào, không nhận từ client.
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { monthKey, monthRangeWhere } from '../../lib/filters';
import { AppError } from '../../middlewares/errorHandler';
import * as shopService from '../shops/shops.service';
import { stateWhere, voucherState, type VoucherState } from './vouchers.common';
import {
  MAX_VOUCHER_DAYS, voucherRulesSchema,
  type CreateVoucherInput, type ListVouchersQuery, type UpdateVoucherInput,
} from './vouchers.schema';

export type VoucherOwner = { scope: 'SHOP'; id_shop: number } | { scope: 'PLATFORM' };

const ownerWhere = (owner: VoucherOwner): Prisma.VoucherWhereInput =>
  owner.scope === 'SHOP' ? { scope: 'SHOP', id_shop: owner.id_shop } : { scope: 'PLATFORM' };

const manageSelect = {
  id_voucher: true, code: true, name: true,
  discount_type: true, discount_value: true, max_discount: true, min_order_value: true,
  usage_limit: true, used_count: true, start_at: true, end_at: true, created_at: true, updated_at: true,
} satisfies Prisma.VoucherSelect;

type ManagedVoucher = Prisma.VoucherGetPayload<{ select: typeof manageSelect }>;

const withState = (v: ManagedVoucher, now = new Date()) => ({
  ...v,
  state: voucherState(v, now),
  remaining: v.usage_limit - v.used_count,
});

const STATUS_TO_STATE: Record<NonNullable<ListVouchersQuery['status']>, VoucherState> = {
  upcoming: 'UPCOMING', ongoing: 'ONGOING', ended: 'ENDED',
};

// Mã voucher là duy nhất trên toàn sàn
function codeConflict(err: unknown): never {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    throw new AppError(409, 'VOUCHER_CODE_EXISTS', 'Mã voucher đã tồn tại');
  }
  throw err;
}

const statusChanged = () =>
  new AppError(409, 'VOUCHER_STATUS_CHANGED', 'Voucher vừa thay đổi trạng thái, vui lòng tải lại');

// ---------------- Quản lý ----------------

// Số voucher mỗi nhóm trên toàn bộ kết quả lọc (không chỉ trang hiện tại)
async function countGroups(where: Prisma.VoucherWhereInput, group: NonNullable<ListVouchersQuery['group']>) {
  const rows = await prisma.voucher.findMany({ where, select: { discount_type: true, start_at: true, end_at: true } });
  const counts = new Map<string, number>();
  for (const v of rows) {
    const key = group === 'discount_type' ? v.discount_type : monthKey(group === 'start_month' ? v.start_at : v.end_at);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const keys = [...counts.keys()].sort();
  if (group !== 'discount_type') keys.reverse();   // tháng mới nhất trước, khớp thứ tự danh sách
  return keys.map((key) => ({ key, count: counts.get(key)! }));
}

// GET /: mới tạo trước; lọc theo trạng thái, tìm theo mã / tên
export async function list(owner: VoucherOwner, query: ListVouchersQuery) {
  const { status, q, discount_type, start_month, end_month, group, page, limit } = query;
  const now = new Date();
  const where: Prisma.VoucherWhereInput = {
    ...ownerWhere(owner),
    ...(status && stateWhere(STATUS_TO_STATE[status], now)),
    ...(discount_type && { discount_type }),
    ...(start_month && { start_at: monthRangeWhere(start_month) }),
    ...(end_month && { end_at: monthRangeWhere(end_month) }),
    ...(q && {
      OR: [
        { code: { contains: q, mode: 'insensitive' } },
        { name: { contains: q, mode: 'insensitive' } },
      ],
    }),
  };

  // Gom nhóm: xếp theo khóa nhóm trước (tháng: mới nhất trước), trong nhóm mới tạo trước
  const orderBy: Prisma.VoucherOrderByWithRelationInput[] = [
    ...(group === 'discount_type' ? [{ discount_type: 'asc' as const }] : []),
    ...(group === 'start_month' ? [{ start_at: 'desc' as const }] : []),
    ...(group === 'end_month' ? [{ end_at: 'desc' as const }] : []),
    { created_at: 'desc' },
    { id_voucher: 'desc' },
  ];

  const [rows, total] = await prisma.$transaction([
    prisma.voucher.findMany({ where, orderBy, skip: (page - 1) * limit, take: limit, select: manageSelect }),
    prisma.voucher.count({ where }),
  ]);
  const groups = group ? await countGroups(where, group) : undefined;
  return {
    items: rows.map((v) => withState(v, now)),
    meta: { page, limit, total, total_pages: Math.ceil(total / limit), ...(groups && { groups }) },
  };
}

async function findOwned(owner: VoucherOwner, id_voucher: number) {
  const voucher = await prisma.voucher.findFirst({ where: { id_voucher, ...ownerWhere(owner) }, select: manageSelect });
  if (!voucher) throw new AppError(404, 'VOUCHER_NOT_FOUND', 'Không tìm thấy voucher');
  return voucher;
}

// GET /:id
export async function getDetail(owner: VoucherOwner, id_voucher: number) {
  return withState(await findOwned(owner, id_voucher));
}

// POST /
export async function create(owner: VoucherOwner, input: CreateVoucherInput) {
  const voucher = await prisma.voucher
    .create({
      data: {
        ...input,
        max_discount: input.discount_type === 'PERCENT' ? input.max_discount : null, // giảm cố định: không có mức tối đa
        scope: owner.scope,
        id_shop: owner.scope === 'SHOP' ? owner.id_shop : null,
      },
      select: manageSelect,
    })
    .catch(codeConflict);
  return withState(voucher);
}

// Trường nào thực sự đổi so với hiện tại (client gửi lại nguyên form cũng không sao)
function changedKeys(current: ManagedVoucher, input: UpdateVoucherInput) {
  return (Object.keys(input) as (keyof UpdateVoucherInput)[]).filter((key) => {
    const next = input[key];
    const prev = current[key];
    if (next instanceof Date && prev instanceof Date) return next.getTime() !== prev.getTime();
    if (prev instanceof Prisma.Decimal) return next === null || !prev.equals(next as number);
    return next !== prev;
  });
}

const ONGOING_EDITABLE = ['name', 'usage_limit', 'end_at'] as const;

/**
 * PATCH /:id
 * - Chưa bắt đầu: sửa được mọi trường (gộp với dữ liệu cũ rồi kiểm tra lại toàn bộ quy tắc).
 * - Đang diễn ra: chỉ đổi tên, tăng số lượt, gia hạn (người mua đã thấy / đã dùng theo điều kiện cũ).
 * - Đã kết thúc: không sửa được.
 * Cập nhật có điều kiện theo thời gian: voucher vừa chuyển trạng thái giữa lúc đọc và lúc ghi → 409.
 */
export async function update(owner: VoucherOwner, id_voucher: number, input: UpdateVoucherInput) {
  const current = await findOwned(owner, id_voucher);
  const now = new Date();
  const state = voucherState(current, now);
  if (state === 'ENDED') throw new AppError(422, 'VOUCHER_ENDED', 'Voucher đã kết thúc, không sửa được');

  const changed = changedKeys(current, input);
  if (changed.length === 0) return withState(current, now);

  let data: Prisma.VoucherUpdateManyMutationInput;
  let where: Prisma.VoucherWhereInput;

  if (state === 'UPCOMING') {
    const merged = voucherRulesSchema.parse({
      ...current,
      discount_value: current.discount_value.toNumber(),
      max_discount: current.max_discount?.toNumber() ?? null,
      min_order_value: current.min_order_value.toNumber(),
      ...input,
    });
    data = {
      code: merged.code,
      name: merged.name,
      discount_type: merged.discount_type,
      discount_value: merged.discount_value,
      max_discount: merged.discount_type === 'PERCENT' ? merged.max_discount : null,
      min_order_value: merged.min_order_value,
      usage_limit: merged.usage_limit,
      start_at: merged.start_at,
      end_at: merged.end_at,
    };
    where = { start_at: { gt: now } }; // vẫn chưa bắt đầu
  } else {
    const locked = changed.filter((key) => !(ONGOING_EDITABLE as readonly string[]).includes(key));
    if (locked.length > 0) {
      throw new AppError(422, 'VOUCHER_FIELD_LOCKED',
        `Voucher đang diễn ra chỉ đổi được tên, tăng số lượt, gia hạn (không sửa được: ${locked.join(', ')})`);
    }
    if (input.usage_limit !== undefined && input.usage_limit < current.usage_limit) {
      throw new AppError(422, 'VOUCHER_FIELD_LOCKED', 'Voucher đang diễn ra chỉ được tăng số lượt');
    }
    if (input.end_at) {
      if (input.end_at < current.end_at) {
        throw new AppError(422, 'VOUCHER_FIELD_LOCKED', 'Voucher đang diễn ra chỉ được gia hạn (lùi thời gian kết thúc)');
      }
      if (input.end_at.getTime() - current.start_at.getTime() > MAX_VOUCHER_DAYS * 24 * 3600_000) {
        throw new AppError(422, 'VOUCHER_FIELD_LOCKED', `Voucher chạy tối đa ${MAX_VOUCHER_DAYS} ngày`);
      }
    }
    data = { name: input.name, usage_limit: input.usage_limit, end_at: input.end_at };
    where = stateWhere('ONGOING', now);
  }

  const { count } = await prisma.voucher
    .updateMany({ where: { id_voucher, ...ownerWhere(owner), ...where }, data })
    .catch(codeConflict);
  if (count === 0) throw statusChanged();
  return getDetail(owner, id_voucher);
}

// PATCH /:id/end: kết thúc sớm voucher đang diễn ra (end_at = bây giờ). Đơn đã đặt vẫn giữ giảm giá.
export async function end(owner: VoucherOwner, id_voucher: number) {
  const current = await findOwned(owner, id_voucher);
  const now = new Date();
  if (voucherState(current, now) !== 'ONGOING') {
    throw new AppError(422, 'VOUCHER_NOT_ONGOING', 'Chỉ kết thúc sớm được voucher đang diễn ra (voucher chưa bắt đầu thì xóa)');
  }
  const { count } = await prisma.voucher.updateMany({
    where: { id_voucher, ...ownerWhere(owner), start_at: { lt: now }, end_at: { gt: now } },
    data: { end_at: now },
  });
  if (count === 0) throw statusChanged();
  return getDetail(owner, id_voucher);
}

// DELETE /:id: chỉ xóa được voucher chưa bắt đầu (chưa ai dùng). Đã diễn ra thì giữ lại vì đơn hàng tham chiếu tới.
export async function remove(owner: VoucherOwner, id_voucher: number) {
  const current = await findOwned(owner, id_voucher);
  const now = new Date();
  if (voucherState(current, now) !== 'UPCOMING') {
    throw new AppError(422, 'VOUCHER_NOT_DELETABLE', 'Chỉ xóa được voucher chưa bắt đầu (voucher đang diễn ra thì kết thúc sớm)');
  }
  const { count } = await prisma.voucher.deleteMany({
    where: { id_voucher, ...ownerWhere(owner), start_at: { gt: now }, used_count: 0 },
  });
  if (count === 0) throw statusChanged();
}

// ---------------- Công khai ----------------

const publicSelect = {
  code: true, name: true, discount_type: true, discount_value: true, max_discount: true, min_order_value: true,
  usage_limit: true, used_count: true, start_at: true, end_at: true,
} satisfies Prisma.VoucherSelect;

// Voucher đang diễn ra và còn lượt, sắp hết hạn xếp trước.
// Có id_user thì bỏ các mã người đó đã dùng (mỗi người mỗi mã 1 lần), để không gợi ý mã bấm vào sẽ báo lỗi.
async function listAvailable(where: Prisma.VoucherWhereInput, id_user?: number) {
  const now = new Date();
  const rows = await prisma.voucher.findMany({
    where: {
      ...where,
      ...stateWhere('ONGOING', now),
      used_count: { lt: prisma.voucher.fields.usage_limit },
      ...(id_user ? { usages: { none: { id_user } } } : {}),
    },
    orderBy: [{ end_at: 'asc' }, { id_voucher: 'asc' }],
    take: 50,
    select: publicSelect,
  });
  return rows.map(({ usage_limit, used_count, ...v }) => ({ ...v, remaining: usage_limit - used_count }));
}

// GET /vouchers: voucher sàn
export function listPlatform(id_user?: number) {
  return listAvailable({ scope: 'PLATFORM' }, id_user);
}

// GET /shops/:slug/vouchers: voucher của shop (shop phải đang hoạt động)
export async function listByShop(slug: string, id_user?: number) {
  const shop = await shopService.getBySlug(slug); // 404 SHOP_NOT_FOUND
  return listAvailable({ scope: 'SHOP', id_shop: shop.id_shop }, id_user);
}
