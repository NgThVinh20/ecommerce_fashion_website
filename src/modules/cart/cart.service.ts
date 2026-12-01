// Giỏ hàng của người mua.
// Mọi truy vấn đều lọc theo id_user lấy từ token: món trong giỏ của người khác coi như không tồn tại (404).
// Giỏ không lưu giá: mỗi lần xem đều lấy giá hiện tại của SKU (giá chỉ được chốt khi đặt hàng).
// Thêm vào giỏ không giữ hàng: tồn kho chỉ bị trừ lúc đặt hàng.
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../middlewares/errorHandler';
import { MAX_CART_ITEMS, MAX_QUANTITY, type AddCartItemInput, type UpdateCartItemInput } from './cart.schema';

// Thông tin SKU cần cho giỏ: giá, tồn kho, trạng thái sản phẩm và shop
const skuSelect = {
  id_sku: true, size: true, color: true, price: true, stock: true, image_url: true, is_active: true,
  product: {
    select: {
      id_product: true, product_name: true, images: true, status: true,
      shop: { select: { id_shop: true, id_user: true, shop_name: true, slug: true, status: true } },
    },
  },
} satisfies Prisma.SkuSelect;

const itemSelect = {
  id_cart_item: true,
  quantity: true,
  sku: { select: skuSelect },
} satisfies Prisma.CartItemSelect;

type CartSku = Prisma.SkuGetPayload<{ select: typeof skuSelect }>;
type CartItemRow = Prisma.CartItemGetPayload<{ select: typeof itemSelect }>;

export type UnavailableReason =
  | 'SHOP_UNAVAILABLE'     // shop bị khóa
  | 'PRODUCT_UNAVAILABLE'  // sản phẩm bị ẩn, bị cấm hoặc đã xóa
  | 'SKU_INACTIVE'         // người bán ngừng bán biến thể này
  | 'OUT_OF_STOCK'         // hết hàng
  | 'INSUFFICIENT_STOCK';  // còn hàng nhưng ít hơn số lượng trong giỏ

// Hàm dùng chung 

// Lý do món trong giỏ chưa mua được, xét lần lượt: shop, sản phẩm, biến thể, tồn kho.
function unavailableReason(sku: CartSku, quantity: number): UnavailableReason | null {
  if (sku.product.shop.status !== 'ACTIVE') return 'SHOP_UNAVAILABLE';
  if (sku.product.status !== 'ACTIVE') return 'PRODUCT_UNAVAILABLE';
  if (!sku.is_active) return 'SKU_INACTIVE';
  if (sku.stock === 0) return 'OUT_OF_STOCK';
  if (quantity > sku.stock) return 'INSUFFICIENT_STOCK';
  return null;
}

// 1 món trong giỏ: chỉ trả các trường người mua cần 
function formatItem(row: CartItemRow) {
  const { sku, quantity } = row;
  const reason = unavailableReason(sku, quantity);
  return {
    id_cart_item: row.id_cart_item,
    quantity,
    sku: {
      id_sku: sku.id_sku, size: sku.size, color: sku.color,
      price: sku.price, stock: sku.stock, image_url: sku.image_url,
    },
    product: {
      id_product: sku.product.id_product,
      product_name: sku.product.product_name,
      image: sku.product.images[0] ?? null, 
    },
    line_total: sku.price.mul(quantity),
    available: reason === null,
    unavailable_reason: reason,
  };
}

// Tìm SKU người mua muốn thêm hoặc đổi sang; kiểm tra còn bán và không phải hàng của shop mình
async function findSkuForBuyer(id_sku: number, id_user: number) {
  const sku = await prisma.sku.findUnique({ where: { id_sku }, select: skuSelect });
  if (!sku) throw new AppError(404, 'SKU_NOT_FOUND', 'Không tìm thấy biến thể sản phẩm');

  if (sku.product.shop.id_user === id_user) {
    throw new AppError(422, 'CANNOT_BUY_OWN_PRODUCT', 'Không thể mua sản phẩm của shop mình');
  }

  const reason = unavailableReason(sku, 1);
  if (reason === 'SHOP_UNAVAILABLE' || reason === 'PRODUCT_UNAVAILABLE' || reason === 'SKU_INACTIVE') {
    throw new AppError(422, 'SKU_NOT_AVAILABLE', 'Biến thể này hiện không được bán');
  }
  return sku;
}

// Kiểm tra số lượng sau cùng của 1 món: không quá 99 và không quá tồn kho
function ensureQuantity(sku: CartSku, quantity: number, inCart = 0) {
  if (quantity > MAX_QUANTITY) {
    throw new AppError(422, 'QUANTITY_LIMIT', `Mỗi biến thể tối đa ${MAX_QUANTITY} sản phẩm trong giỏ`);
  }
  if (quantity > sku.stock) {
    const message = sku.stock === 0
      ? 'Biến thể này đã hết hàng'
      : `Chỉ còn ${sku.stock} sản phẩm` + (inCart > 0 ? ` (giỏ đã có ${inCart})` : '');
    throw new AppError(422, 'INSUFFICIENT_STOCK', message);
  }
}

//  Xem giỏ 

// Gom theo shop (đơn hàng sẽ tách theo shop). Món chưa mua được vẫn hiện, nhưng không tính vào tiền.
export async function getCart(id_user: number) {
  const rows = await prisma.cartItem.findMany({
    where: { id_user },
    orderBy: [{ created_at: 'desc' }, { id_cart_item: 'desc' }], // món thêm sau lên trước
    select: itemSelect,
  });

  type Item = ReturnType<typeof formatItem>;
  const groups = new Map<number, {
    shop: { id_shop: number; shop_name: string; slug: string };
    items: Item[];
    subtotal: Prisma.Decimal;
  }>();
  let total = new Prisma.Decimal(0);
  let total_quantity = 0;

  for (const row of rows) {
    const { id_shop, shop_name, slug } = row.sku.product.shop;
    let group = groups.get(id_shop);
    // nếu chưa có shop này thì tạo mới và thêm vào map
    if (!group) { 
      group = { shop: { id_shop, shop_name, slug }, items: [], subtotal: new Prisma.Decimal(0) };
      groups.set(id_shop, group);
    }

    const item = formatItem(row);
    group.items.push(item);
    if (item.available) {
      group.subtotal = group.subtotal.add(item.line_total);
      total = total.add(item.line_total);
      total_quantity += item.quantity;
    }
  }

  return { shops: [...groups.values()], total_quantity, total };
}

// CRUD

// Thêm vào giỏ - biến thể đã có trong giỏ thì cộng dồn số lượng
export async function addItem(id_user: number, input: AddCartItemInput) {
  const sku = await findSkuForBuyer(input.id_sku, id_user);
  const key = { id_user_id_sku: { id_user, id_sku: sku.id_sku } };

  const existing = await prisma.cartItem.findUnique({ where: key, select: { quantity: true } });
  const inCart = existing?.quantity ?? 0;
  ensureQuantity(sku, inCart + input.quantity, inCart);

  if (!existing) {
    const count = await prisma.cartItem.count({ where: { id_user } });
    if (count >= MAX_CART_ITEMS) {
      throw new AppError(422, 'CART_LIMIT', `Giỏ hàng tối đa ${MAX_CART_ITEMS} sản phẩm khác nhau`);
    }
  }

  // upsert + increment: hai lần bấm "Thêm" gần như cùng lúc vẫn cộng đủ, không tạo hai dòng.
  const { id_cart_item } = await prisma.cartItem.upsert({
    where: key,
    create: { id_user, id_sku: sku.id_sku, quantity: input.quantity },
    update: { quantity: { increment: input.quantity } },
    select: { id_cart_item: true },
  });
  const row = await prisma.cartItem.findUniqueOrThrow({ where: { id_cart_item }, select: itemSelect });
  return { created: !existing, item: formatItem(row) };
}

// Đổi số lượng, hoặc đổi sang biến thể khác (màu, size) của cùng sản phẩm.
// Nếu biến thể mới đã có trong giỏ thì gộp vào món đó và xóa món hiện tại 
export async function updateItem(id_user: number, id_cart_item: number, input: UpdateCartItemInput) {
  const item = await prisma.cartItem.findFirst({
    where: { id_cart_item, id_user },
    select: { id_sku: true, quantity: true, sku: { select: { id_product: true } } },
  });
  if (!item) throw new AppError(404, 'CART_ITEM_NOT_FOUND', 'Không tìm thấy sản phẩm trong giỏ');

  const quantity = input.quantity ?? item.quantity;
  const targetSkuId = input.id_sku ?? item.id_sku;

  // 1. Chỉ đổi số lượng
  if (targetSkuId === item.id_sku) {
    const sku = await findSkuForBuyer(item.id_sku, id_user);
    ensureQuantity(sku, quantity);
    const row = await prisma.cartItem.update({ where: { id_cart_item }, data: { quantity }, select: itemSelect });
    return formatItem(row);
  }

  // 2. Đổi biến thể: phải cùng sản phẩm
  const sku = await findSkuForBuyer(targetSkuId, id_user);
  if (sku.product.id_product !== item.sku.id_product) {
    throw new AppError(422, 'DIFFERENT_PRODUCT', 'Chỉ được đổi sang biến thể khác của cùng sản phẩm');
  }

  const other = await prisma.cartItem.findUnique({
    where: { id_user_id_sku: { id_user, id_sku: targetSkuId } },
    select: { id_cart_item: true, quantity: true },
  });

  if (!other) {
    ensureQuantity(sku, quantity);
    const row = await prisma.cartItem.update({
      where: { id_cart_item },
      data: { id_sku: targetSkuId, quantity },
      select: itemSelect,
    });
    return formatItem(row);
  }

  // Biến thể mới đã có trong giỏ cộng số lượng vào món đó, xóa món hiện tại
  const merged = other.quantity + quantity;
  ensureQuantity(sku, merged, other.quantity);
  const [row] = await prisma.$transaction([
    prisma.cartItem.update({ where: { id_cart_item: other.id_cart_item }, data: { quantity: merged }, select: itemSelect }),
    prisma.cartItem.delete({ where: { id_cart_item } }),
  ]);
  return formatItem(row);
}

export async function removeItem(id_user: number, id_cart_item: number) {
  const { count } = await prisma.cartItem.deleteMany({ where: { id_cart_item, id_user } });
  if (count === 0) throw new AppError(404, 'CART_ITEM_NOT_FOUND', 'Không tìm thấy sản phẩm trong giỏ');
}

export async function clearCart(id_user: number) {
  await prisma.cartItem.deleteMany({ where: { id_user } });
}