// Dữ liệu tạo / sửa sản phẩm gửi dạng multipart/form-data (kèm file ảnh).
// Form-data chỉ có chuỗi, nên: số gửi dạng chuỗi (server tự đổi), dữ liệu lồng nhau (skus, attributes, keep_images) gửi dạng chuỗi JSON.
import { z } from 'zod';
import { DATE_RANGE_MESSAGE, dateRangeFields, dateRangeValid } from '../../../lib/filters';

const MAX_SKUS = 100;
const MAX_ATTRIBUTES = 20;

// Trường gửi dạng chuỗi JSON: '[{"size":"M"}]' -> [{ size: 'M' }]. Chuỗi sai JSON để nguyên cho Zod báo lỗi.
function jsonField<T extends z.ZodType>(schema: T) {
  return z.preprocess((value) => {
    if (typeof value !== 'string') return value;
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  }, schema);
}

// "true" / "false" trong form-data -> boolean
const formBoolean = z.preprocess((v) => (v === 'true' ? true : v === 'false' ? false : v), z.boolean());

// ---------------- SKU ----------------
const skuFields = {
  sku_code: z.string().trim().min(1).max(50),
  size: z.string().trim().min(1).max(20),
  color: z.string().trim().min(1).max(50),
  price: z.coerce.number().int('Giá phải là số nguyên (đồng)').positive().max(1_000_000_000),
  stock: z.coerce.number().int().min(0).max(1_000_000),
};

// Thêm biến thể: form-data, ảnh riêng (không bắt buộc) ở trường file "image"
export const createSkuSchema = z.object(skuFields);

// Sửa biến thể: size và màu là "danh tính" của biến thể nên không cho sửa;
// muốn đổi thì ngừng bán và thêm biến thể mới. Ảnh mới gửi ở trường file "image".
export const updateSkuSchema = z
  .object({
    sku_code: skuFields.sku_code,
    price: skuFields.price,
    stock: skuFields.stock,
    is_active: formBoolean,
    remove_image: formBoolean, // true = bỏ ảnh riêng của biến thể
  })
  .partial();

// ---------------- Sản phẩm ----------------
// Thông tin đóng gói để tính phí vận chuyển (không gửi khi tạo thì dùng mặc định của hệ thống)
const shippingFields = {
  weight_g: z.coerce.number().int('Cân nặng là số nguyên (gram)').min(1, 'Cân nặng tối thiểu 1g').max(30_000, 'Cân nặng tối đa 30000g'),
  length_cm: z.coerce.number().int().min(1, 'Chiều dài tối thiểu 1cm').max(150, 'Chiều dài tối đa 150cm'),
  width_cm: z.coerce.number().int().min(1, 'Chiều rộng tối thiểu 1cm').max(150, 'Chiều rộng tối đa 150cm'),
  height_cm: z.coerce.number().int().min(1, 'Chiều cao tối thiểu 1cm').max(150, 'Chiều cao tối đa 150cm'),
  goods_type: z.enum(['NORMAL', 'FRAGILE', 'BULKY']),
};

const productFields = {
  product_name: z.string().trim().min(2).max(200),
  id_category: z.coerce.number().int().positive(),
  description: z.string().trim().max(5000).optional(),
  // '{"Chất liệu":"Cotton","Xuất xứ":"Việt Nam"}'
  attributes: jsonField(
    z
      .record(z.string().trim().min(1).max(50), z.string().trim().min(1).max(200))
      .refine((a) => Object.keys(a).length <= MAX_ATTRIBUTES, `Tối đa ${MAX_ATTRIBUTES} thuộc tính`),
  ).optional(),
  ...Object.fromEntries(Object.entries(shippingFields).map(([k, v]) => [k, v.optional()])) as {
    [K in keyof typeof shippingFields]: z.ZodOptional<(typeof shippingFields)[K]>;
  },
};

// Tạo sản phẩm: các trường trên + skus (chuỗi JSON) + file ảnh ở trường "images" (1–9 ảnh)
export const createProductSchema = z
  .object({
    ...productFields,
    skus: jsonField(z.array(createSkuSchema).min(1, 'Cần ít nhất 1 biến thể').max(MAX_SKUS)),
  })
  .superRefine((d, ctx) => {
    // Không trùng (size, màu) và không trùng mã SKU trong cùng một lần gửi
    const variants = new Set<string>();
    const codes = new Set<string>();
    d.skus.forEach((s, i) => {
      const key = `${s.size.toLowerCase()}|${s.color.toLowerCase()}`;
      if (variants.has(key)) {
        ctx.addIssue({ code: 'custom', path: ['skus', i], message: 'Trùng size và màu với biến thể khác' });
      }
      if (codes.has(s.sku_code)) {
        ctx.addIssue({ code: 'custom', path: ['skus', i, 'sku_code'], message: 'Trùng mã SKU' });
      }
      variants.add(key);
      codes.add(s.sku_code);
    });
  });

// Sửa sản phẩm: gửi trường nào sửa trường đó.
// Ảnh: keep_images (chuỗi JSON) = các link ảnh cũ muốn giữ, theo thứ tự; file "images" = ảnh mới thêm vào.
export const updateProductSchema = z
  .object({
    ...productFields,
    keep_images: jsonField(z.array(z.string().trim().url())),
  })
  .partial();

// Người bán chỉ được chuyển giữa ACTIVE và HIDDEN (gửi JSON)
export const productStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'HIDDEN']),
});

// Gửi JSON
export const featuredSchema = z.object({
  is_featured: z.boolean(),
  featured_order: z.number().int().min(1).max(100).optional(),
});

// ---------------- Tham số ----------------
// id sản phẩm (:id) dùng chung, khai báo ở ../products.schema.ts
export const skuIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
  skuId: z.coerce.number().int().positive(),
});

// GET /seller/products?status=&q=&category=&stock=&featured=&from=&to=&sort=&page=&limit=
export const LOW_STOCK_MAX = 5; // "sắp hết hàng": có biến thể đang bán còn từ 1 đến ngần này sản phẩm
export const listOwnProductsQuerySchema = z
  .object({
    status: z.enum(['ACTIVE', 'HIDDEN', 'BANNED']).optional(),
    q: z.string().trim().min(1).max(100).optional(),
    category: z.coerce.number().int().positive().optional(), // gồm cả loại mặt hàng con
    stock: z.enum(['IN_STOCK', 'LOW', 'OUT']).optional(),   // còn hàng / sắp hết / hết hàng (theo biến thể đang bán)
    featured: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
    ...dateRangeFields, // ngày tạo sản phẩm: from / to (yyyy-mm-dd, giờ Việt Nam)
    sort: z.enum(['newest', 'oldest', 'best_selling', 'price_asc', 'price_desc']).default('newest'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine(dateRangeValid, DATE_RANGE_MESSAGE);

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type CreateSkuInput = z.infer<typeof createSkuSchema>;
export type UpdateSkuInput = z.infer<typeof updateSkuSchema>;
export type FeaturedInput = z.infer<typeof featuredSchema>;
export type ListOwnProductsQuery = z.infer<typeof listOwnProductsQuerySchema>;
