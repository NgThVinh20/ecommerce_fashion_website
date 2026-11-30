// Danh mục riêng của shop (khác danh mục sàn): shop tự tạo để sắp xếp sản phẩm trên trang shop.
import { z } from 'zod';

export const MAX_SHOP_CATEGORIES = 20;   // số danh mục tối đa mỗi shop
const MAX_PRODUCTS_PER_REQUEST = 100;    // số sản phẩm tối đa mỗi lần gắn / gỡ

const nameField = z.string().trim().min(1, 'Tên danh mục không được để trống').max(100);

// POST /seller/shop-categories
export const createShopCategorySchema = z.object({
  name: nameField,
  is_visible: z.boolean().optional(),
});

// PATCH /seller/shop-categories/:id
export const updateShopCategorySchema = z
  .object({ name: nameField, is_visible: z.boolean() })
  .partial()
  .refine((d) => Object.keys(d).length > 0, { message: 'Cần gửi ít nhất một trường để sửa' });

// PATCH /seller/shop-categories/reorder: gửi đủ id các danh mục theo thứ tự mới
export const reorderShopCategoriesSchema = z.object({
  ids: z
    .array(z.number().int().positive())
    .min(1)
    .max(MAX_SHOP_CATEGORIES)
    .refine((ids) => new Set(ids).size === ids.length, { message: 'Danh sách id bị trùng' }),
});

// POST, DELETE /seller/shop-categories/:id/products
export const productIdsSchema = z.object({
  product_ids: z
    .array(z.number().int().positive())
    .min(1)
    .max(MAX_PRODUCTS_PER_REQUEST)
    .transform((ids) => [...new Set(ids)]), // bỏ id trùng
});

export const shopCategoryIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type CreateShopCategoryInput = z.infer<typeof createShopCategorySchema>;
export type UpdateShopCategoryInput = z.infer<typeof updateShopCategorySchema>;
