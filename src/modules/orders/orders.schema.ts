import { z } from 'zod';
import { DATE_RANGE_MESSAGE, dateRangeFields, dateRangeValid, shopQueryField } from '../../lib/filters';
import { voucherCodesField } from '../vouchers/vouchers.schema';

export const MAX_ORDER_ITEMS = 100; // bằng giới hạn số món trong giỏ

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
};

// Các món trong giỏ được chọn để đặt: bỏ trùng, sắp xếp tăng dần
const cartItemIdsField = z
  .array(z.number().int().positive())
  .min(1, 'Chọn ít nhất 1 sản phẩm')
  .max(MAX_ORDER_ITEMS, `Tối đa ${MAX_ORDER_ITEMS} sản phẩm mỗi đơn`)
  .transform((ids) => [...new Set(ids)].sort((a, b) => a - b));

// preview
export const previewOrderSchema = z.object({
  cart_item_ids: cartItemIdsField,
  voucher_codes: voucherCodesField, // 1 mã sàn + 1 mã mỗi shop, không bắt buộc
  id_shipping_method: z.number().int().positive().optional(), // không gửi = phương thức mặc định
});

// POST /orders
export const createOrderSchema = z.object({
  cart_item_ids: cartItemIdsField,
  voucher_codes: voucherCodesField,
  id_shipping_method: z.number().int().positive().optional(), // không gửi = phương thức mặc định
  receiver_name: z.string().trim().min(2, 'Tên người nhận tối thiểu 2 ký tự').max(100),
  receiver_phone: z.string().trim().regex(/^0\d{9,10}$/, 'Số điện thoại không hợp lệ'),
  shipping_address: z.string().trim().min(10, 'Địa chỉ tối thiểu 10 ký tự').max(500),
  note: z.string().trim().max(500).optional(),
  payment_method: z.enum(['COD', 'VNPAY']),
});

// Trạng thái đơn con dùng để lọc
const subOrderStatusField = z.enum([
  'PENDING_PAYMENT', 'PENDING', 'CONFIRMED', 'SHIPPING', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'RETURNED',
]);


export const listMyOrdersQuerySchema = z.object({
  status: subOrderStatusField.optional(),
  ...pagination,
});

// lấy danh sách các đơn hàng thuộc Shop của mình
export const listShopOrdersQuerySchema = z.object({
  status: subOrderStatusField.exclude(['PENDING_PAYMENT']).optional(),
  q: z.string().trim().min(1).max(30).optional(), // tìm theo mã đơn
  ...pagination,
});

// admin xem tất cả các danh sách trong hệ thống
export const listAllOrdersQuerySchema = z
  .object({
    status: subOrderStatusField.optional(),
    // lọc theo hoàn tiền, vd REQUESTED: yêu cầu chờ duyệt, FAILED: cần thử lại
    refund_status: z.enum(['NONE', 'REQUESTED', 'APPROVED', 'PROCESSING', 'REFUNDED', 'FAILED', 'REJECTED']).optional(),
    q: z.string().trim().min(1).max(100).optional(), // mã đơn hoặc email người mua
    shop_q: shopQueryField.optional(),                // tên shop
    shop: z.coerce.number().int().positive().optional(), // id_shop
    payment_method: z.enum(['COD', 'VNPAY']).optional(),
    ...dateRangeFields,                               // ngày đặt: from / to (yyyy-mm-dd)
    ...pagination,
  })
  .refine(dateRangeValid, DATE_RANGE_MESSAGE);

// Người bán hủy: bắt buộc lý do
export const cancelReasonSchema = z.object({
  reason: z.string().trim().min(5, 'Lý do tối thiểu 5 ký tự').max(500),
});

// Người mua hủy: lý do không bắt buộc
export const buyerCancelSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

export const orderIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type ListMyOrdersQuery = z.infer<typeof listMyOrdersQuerySchema>;
export type ListShopOrdersQuery = z.infer<typeof listShopOrdersQuerySchema>;
export type ListAllOrdersQuery = z.infer<typeof listAllOrdersQuerySchema>;