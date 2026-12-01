
import { z } from 'zod';

export const MAX_QUANTITY = 99;     // số lượng tối đa của một biến thể trong giỏ
export const MAX_CART_ITEMS = 100;  // số biến thể khác nhau tối đa trong giỏ

const idField = z.number().int().positive();
const quantityField = z
  .number()
  .int('Số lượng phải là số nguyên')
  .min(1, 'Số lượng tối thiểu là 1')
  .max(MAX_QUANTITY, `Số lượng tối đa là ${MAX_QUANTITY}`);


export const addCartItemSchema = z.object({
  id_sku: idField,
  quantity: quantityField.default(1),
});


export const updateCartItemSchema = z
  .object({ quantity: quantityField, id_sku: idField })
  .partial()
  .refine((d) => Object.keys(d).length > 0, { message: 'Cần gửi ít nhất một trường để sửa' });

export const cartItemIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type AddCartItemInput = z.infer<typeof addCartItemSchema>;
export type UpdateCartItemInput = z.infer<typeof updateCartItemSchema>;