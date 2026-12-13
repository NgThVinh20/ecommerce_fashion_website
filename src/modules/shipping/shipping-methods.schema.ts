import { z } from 'zod';

const money = z.coerce.number().int('Số tiền phải là số nguyên (đồng)').min(0).max(10_000_000);

const fields = {
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_]{2,30}$/, 'Mã gồm chữ hoa, số, gạch dưới (2-30 ký tự)'),
  name: z.string().trim().min(2, 'Tên tối thiểu 2 ký tự').max(100),
  description: z.string().trim().max(255).nullish(),
  base_fee: money,
  base_weight_g: z.coerce.number().int().min(100).max(30_000),
  extra_fee_per_500g: money,
  fragile_surcharge: money,
  bulky_surcharge: money,
  max_weight_g: z.coerce.number().int().min(500).max(100_000),
  est_days_min: z.coerce.number().int().min(0).max(30),
  est_days_max: z.coerce.number().int().min(0).max(30),
  is_active: z.boolean(),
  is_default: z.boolean(),
  sort_order: z.coerce.number().int().min(0).max(1000),
};

const check = (d: { est_days_min?: number; est_days_max?: number; base_weight_g?: number; max_weight_g?: number }, ctx: z.RefinementCtx) => {
  if (d.est_days_min !== undefined && d.est_days_max !== undefined && d.est_days_min > d.est_days_max) {
    ctx.addIssue({ code: 'custom', path: ['est_days_max'], message: 'Số ngày giao tối đa phải ≥ tối thiểu' });
  }
  if (d.base_weight_g !== undefined && d.max_weight_g !== undefined && d.base_weight_g > d.max_weight_g) {
    ctx.addIssue({ code: 'custom', path: ['max_weight_g'], message: 'Cân nặng tối đa phải ≥ cân nặng của phí cơ bản' });
  }
};

export const createShippingMethodSchema = z
  .object({
    ...fields,
    description: fields.description.optional(),
    extra_fee_per_500g: fields.extra_fee_per_500g.default(0),
    fragile_surcharge: fields.fragile_surcharge.default(0),
    bulky_surcharge: fields.bulky_surcharge.default(0),
    base_weight_g: fields.base_weight_g.default(1000),
    max_weight_g: fields.max_weight_g.default(30_000),
    est_days_min: fields.est_days_min.default(2),
    est_days_max: fields.est_days_max.default(4),
    is_active: fields.is_active.default(true),
    is_default: fields.is_default.default(false),
    sort_order: fields.sort_order.default(0),
  })
  .superRefine(check);

export const updateShippingMethodSchema = z.object(fields).partial().omit({ code: true }).superRefine(check);

export const shippingMethodIdParamSchema = z.object({ id: z.coerce.number().int().positive() });

export type CreateShippingMethodInput = z.infer<typeof createShippingMethodSchema>;
export type UpdateShippingMethodInput = z.infer<typeof updateShippingMethodSchema>;
