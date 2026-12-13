// Tài liệu API (OpenAPI 3.1) sinh từ chính các Zod schema dùng để kiểm tra dữ liệu.
// Body, query, tham số đường dẫn lấy từ schema bằng z.toJSONSchema (có sẵn trong Zod 4):
// sửa schema là tài liệu tự đúng theo. Phần mô tả, quyền, mã lỗi viết ở danh sách bên dưới.
import { z } from 'zod';
import { env } from '../config/env';
import * as auth from '../modules/auth/auth.schema';
import * as cart from '../modules/cart/cart.schema';
import * as categories from '../modules/categories/categories.schema';
import * as shopCategories from '../modules/categories/shop/shop-categories.schema';
import * as orders from '../modules/orders/orders.schema';
import * as reviews from '../modules/reviews/reviews.schema';
import * as adminProducts from '../modules/products/admin/admin-products.schema';
import * as products from '../modules/products/products.schema';
import * as shopProducts from '../modules/products/shop/shop-products.schema';
import * as shipping from '../modules/shipping/shipping.schema';
import * as adminShops from '../modules/shops/admin/admin-shops.schema';
import * as sellerShops from '../modules/shops/seller/seller-shops.schema';
import * as shops from '../modules/shops/shops.schema';
import * as vouchers from '../modules/vouchers/vouchers.schema';
import * as wallet from '../modules/wallet/wallet.schema';

type AnyObject = z.ZodObject<z.ZodRawShape>;

type Op = {
  summary: string;
  description?: string;
  roles?: string;                      // vai trò được gọi; bỏ trống = công khai, không cần token
  params?: AnyObject;                  // tham số trên đường dẫn (:id, :slug...)
  query?: AnyObject;
  body?: z.ZodType;                    // JSON
  form?: { schema: AnyObject; files: string | string[]; multiple?: boolean }; // multipart/form-data: trường lồng nhau gửi dạng chuỗi JSON; files là mảng = nhiều trường file, mỗi trường 1 ảnh
  idempotency?: boolean;               // bắt buộc header Idempotency-Key
  signature?: boolean;                 // header X-Signature (webhook đơn vị vận chuyển)
  status?: number;                     // mã thành công (mặc định 200)
  errors?: string;                     // mã lỗi nghiệp vụ hay gặp
};

type Group = { tag: string; description: string; prefix: string; ops: Record<string, Op> };

const BUYER = 'CUSTOMER, SELLER';

// ======================================================================
// Danh sách API theo nhóm. Khóa: "<phương thức> <đường dẫn sau prefix>"
// ======================================================================
const groups: Group[] = [
  {
    tag: 'Xác thực', prefix: '/auth',
    description: 'Đăng ký, xác thực email bằng OTP, đăng nhập, làm mới token, quên mật khẩu',
    ops: {
      'post /register': { summary: 'Đăng ký tài khoản (tự gửi OTP về email)', body: auth.registerSchema, status: 201, errors: 'EMAIL_EXISTS (409)' },
      'post /email/send-otp': { summary: 'Gửi lại mã OTP xác thực email', body: auth.sendEmailOtpSchema, errors: 'OTP_TOO_FREQUENT (429)' },
      'post /email/verify': { summary: 'Xác thực email bằng OTP', body: auth.verifyEmailOtpSchema, errors: 'OTP sai / hết hạn (422), OTP_TOO_MANY_ATTEMPTS (429)' },
      'post /login': { summary: 'Đăng nhập, nhận access token (15 phút) và refresh token (7 ngày)', body: auth.loginSchema, errors: 'Sai email / mật khẩu (401), email chưa xác thực (403)' },
      'post /refresh': { summary: 'Đổi refresh token lấy cặp token mới (xoay vòng)', body: auth.refreshSchema },
      'post /logout': { summary: 'Đăng xuất (xóa refresh token)', body: auth.refreshSchema },
      'get /me': { summary: 'Thông tin tài khoản đang đăng nhập', roles: 'Mọi vai trò' },
      'post /password/forgot': { summary: 'Quên mật khẩu: gửi mã OTP đặt lại mật khẩu về email (luôn trả cùng thông báo)', body: auth.forgotPasswordSchema, errors: 'OTP_TOO_FREQUENT (429)' },
      'post /password/reset': { summary: 'Đặt lại mật khẩu bằng OTP, đăng xuất mọi thiết bị', body: auth.resetPasswordSchema, errors: 'OTP sai / hết hạn (422), OTP_TOO_MANY_ATTEMPTS (429)' },
    },
  },
  {
    tag: 'Danh mục sàn (công khai)', prefix: '/categories',
    description: 'Cây loại mặt hàng của sàn (tối đa 3 cấp)',
    ops: {
      'get /': { summary: 'Cây danh mục sàn' },
    },
  },
  {
    tag: 'Sản phẩm (công khai)', prefix: '/products',
    description: 'Tìm kiếm, xem sản phẩm đang bán',
    ops: {
      'get /': { summary: 'Tìm kiếm, lọc, sắp xếp sản phẩm', query: products.searchProductsQuerySchema },
      'get /:id': { summary: 'Chi tiết sản phẩm, kèm breadcrumb danh mục, các SKU, điểm đánh giá', params: products.productIdParamSchema, errors: 'PRODUCT_NOT_FOUND (404)' },
      'get /:id/reviews': { summary: 'Đánh giá đang hiện của sản phẩm (lọc số sao, có ảnh) kèm summary: điểm trung bình, số đánh giá theo từng mức sao', params: products.productIdParamSchema, query: reviews.productReviewsQuerySchema, errors: 'PRODUCT_NOT_FOUND (404)' },
    },
  },
  {
    tag: 'Shop (công khai)', prefix: '/shops',
    description: 'Trang shop, sản phẩm, danh mục shop, voucher shop',
    ops: {
      'get /:slug': { summary: 'Trang shop: thông tin, logo, ảnh bìa, số sản phẩm, tổng lượt bán, điểm đánh giá', params: shops.slugParamSchema, errors: 'SHOP_NOT_FOUND (404)' },
      'get /:slug/products': { summary: 'Sản phẩm của shop (lọc theo danh mục shop)', params: products.shopSlugParamSchema, query: products.shopProductsQuerySchema },
      'get /:slug/products/featured': { summary: 'Sản phẩm nổi bật của shop', params: products.shopSlugParamSchema },
      'get /:slug/categories': { summary: 'Danh mục của shop', params: products.shopSlugParamSchema },
      'get /:slug/vouchers': { summary: 'Voucher shop đang diễn ra, còn lượt (gửi kèm token thì bỏ mã người đó đã dùng)', params: products.shopSlugParamSchema },
    },
  },
  {
    tag: 'Voucher (công khai)', prefix: '/vouchers',
    description: 'Voucher sàn đang diễn ra',
    ops: {
      'get /': { summary: 'Voucher sàn đang diễn ra, còn lượt, sắp hết hạn trước (gửi kèm token thì bỏ mã người đó đã dùng)' },
    },
  },
  {
    tag: 'Đăng ký mở shop', prefix: '/shops',
    description: 'Khách hàng đăng ký mở gian hàng, sửa hồ sơ khi chờ duyệt / bị từ chối',
    ops: {
      'post /': { summary: 'Đăng ký mở shop (chờ admin duyệt), kèm số CCCD và ảnh hai mặt', description: 'multipart/form-data. Số CCCD (12 số) và ảnh hai mặt (cccd_front, cccd_back) được mã hóa AES-256-GCM trước khi lưu; ảnh lưu riêng tư trên Cloudinary. Chỉ admin xem được bản giải mã.', roles: 'CUSTOMER', form: { schema: sellerShops.registerShopSchema, files: ['cccd_front', 'cccd_back'] }, status: 201, errors: 'SHOP_EXISTS, SHOP_NAME_EXISTS (409), INVALID_FILE_TYPE (400)' },
      'get /info': { summary: 'Hồ sơ shop của tôi (kèm lý do từ chối / khóa, số CCCD đã che)', roles: 'Mọi vai trò' },
      'patch /info': { summary: 'Sửa hồ sơ khi PENDING / REJECTED (REJECTED thì tự gửi lại), có thể đổi số CCCD / ảnh CCCD', description: 'Gửi JSON, hoặc multipart/form-data khi kèm ảnh CCCD (cccd_front, cccd_back). Cần ít nhất một trường hoặc một ảnh.', roles: 'CUSTOMER', form: { schema: sellerShops.updateApplicationSchema, files: ['cccd_front', 'cccd_back'] }, errors: 'SHOP_NOT_EDITABLE (422), SHOP_STATUS_CHANGED (409)' },
    },
  },
  {
    tag: 'Giỏ hàng', prefix: '/cart',
    description: 'Giỏ hàng gom theo shop; không lưu giá, không giữ hàng',
    ops: {
      'get /': { summary: 'Xem giỏ (gom theo shop, tạm tính)', roles: BUYER },
      'delete /': { summary: 'Xóa cả giỏ', roles: BUYER, status: 204 },
      'post /items': { summary: 'Thêm SKU vào giỏ (trùng thì cộng dồn)', roles: BUYER, body: cart.addCartItemSchema, status: 201, errors: 'SKU_NOT_AVAILABLE, INSUFFICIENT_STOCK, CANNOT_BUY_OWN_PRODUCT, QUANTITY_LIMIT, CART_LIMIT (422)' },
      'patch /items/:id': { summary: 'Đổi số lượng / đổi biến thể', roles: BUYER, params: cart.cartItemIdParamSchema, body: cart.updateCartItemSchema, errors: 'CART_ITEM_NOT_FOUND (404), DIFFERENT_PRODUCT (422)' },
      'delete /items/:id': { summary: 'Xóa một món', roles: BUYER, params: cart.cartItemIdParamSchema, status: 204 },
    },
  },
  {
    tag: 'Đặt hàng (người mua)', prefix: '/orders',
    description: 'Xem trước, đặt hàng (tách đơn theo shop), xem, hủy, xác nhận đã nhận hàng',
    ops: {
      'post /preview': { summary: 'Xem trước: tiền hàng, phí ship, voucher, tổng tiền (không ghi gì)', roles: BUYER, body: orders.previewOrderSchema, errors: 'VOUCHER_* (404 / 422), INSUFFICIENT_STOCK (422)' },
      'post /': {
        summary: 'Đặt hàng', roles: BUYER, body: orders.createOrderSchema, idempotency: true, status: 201,
        description: 'Một transaction: kiểm tra lại giỏ, xóa món khỏi giỏ, trừ kho có điều kiện, giữ lượt voucher, tạo đơn tổng + đơn con theo shop. COD → PENDING; VNPAY → PENDING_PAYMENT (tự hủy khi quá hạn).',
        errors: 'CART_CHANGED, REQUEST_IN_PROGRESS (409), INSUFFICIENT_STOCK, VOUCHER_USED_UP, VOUCHER_ALREADY_USED, IDEMPOTENCY_KEY_REUSED (422)',
      },
      'get /': { summary: 'Đơn của tôi (theo đơn con)', roles: BUYER, query: orders.listMyOrdersQuerySchema },
      'get /:id': { summary: 'Chi tiết đơn tổng', roles: BUYER, params: orders.orderIdParamSchema, errors: 'ORDER_NOT_FOUND (404)' },
      'patch /sub-orders/:id/cancel': { summary: 'Hủy đơn con (đã thanh toán: bắt buộc lý do, chờ admin duyệt hoàn tiền)', roles: BUYER, params: orders.orderIdParamSchema, body: orders.buyerCancelSchema, errors: 'REFUND_REASON_REQUIRED (400), ORDER_NOT_CANCELLABLE (422), ORDER_STATUS_CHANGED (409)' },
      'patch /sub-orders/:id/complete': { summary: '"Đã nhận hàng": DELIVERED → COMPLETED', roles: BUYER, params: orders.orderIdParamSchema, errors: 'ORDER_NOT_COMPLETABLE (422), ORDER_STATUS_CHANGED (409)' },
      'post /:id/payments/vnpay': { summary: 'Tạo link thanh toán VNPay cho đơn tổng', roles: BUYER, params: orders.orderIdParamSchema, status: 201, errors: 'PAYMENT_METHOD_MISMATCH, ORDER_ALREADY_PAID, ORDER_PAYMENT_EXPIRED, PAYMENT_ATTEMPTS_EXCEEDED (422), PAYMENT_NOT_CONFIGURED (503)' },
    },
  },
  {
    tag: 'Đánh giá (người mua)', prefix: '/reviews',
    description: 'Đánh giá sản phẩm sau khi đơn con hoàn tất: mỗi dòng hàng 1 lần, kèm tối đa 5 ảnh',
    ops: {
      'post /': { summary: 'Viết đánh giá (1–5 sao, bình luận, tối đa 5 ảnh)', roles: BUYER, form: { schema: reviews.createReviewSchema, files: 'images', multiple: true }, status: 201, errors: 'ORDER_ITEM_NOT_FOUND (404), ORDER_NOT_COMPLETED (422), REVIEW_EXISTS (409)' },
      'get /pending': { summary: 'Sản phẩm chờ đánh giá (đơn con đã hoàn tất, chưa đánh giá)', roles: BUYER, query: reviews.myReviewsQuerySchema },
      'get /me': { summary: 'Đánh giá của tôi (kể cả bị ẩn, kèm lý do)', roles: BUYER, query: reviews.myReviewsQuerySchema },
    },
  },
  {
    tag: 'VNPay', prefix: '/payments/vnpay',
    description: 'Máy chủ VNPay và trình duyệt gọi vào, không có token; an toàn nhờ kiểm chữ ký HMAC-SHA512',
    ops: {
      'get /ipn': {
        summary: 'IPN: VNPay báo kết quả thanh toán (chỉ IPN mới cập nhật đơn)',
        description: 'Tham số vnp_* do VNPay gửi, kèm vnp_SecureHash. Luôn trả HTTP 200 với { RspCode, Message }: 97 sai chữ ký, 01 không có giao dịch, 04 sai số tiền, 02 đã xử lý, 00 thành công, 99 lỗi khác.',
      },
      'get /return': { summary: 'Return URL: trình duyệt người mua quay về (chỉ hiển thị kết quả)', errors: 'INVALID_SIGNATURE (400)' },
    },
  },
  {
    tag: 'Webhook giao hàng', prefix: '/shipping',
    description: 'Đơn vị vận chuyển (giả lập) báo kết quả giao hàng, không có token; an toàn nhờ chữ ký HMAC-SHA256',
    ops: {
      'post /webhook': {
        summary: 'Báo giao thành công (DELIVERED) hoặc giao thất bại (FAILED)', body: shipping.shippingWebhookSchema, signature: true,
        description: 'X-Signature = HMAC-SHA256(SHIPPING_WEBHOOK_SECRET, "tracking_code|status|reason|timestamp"), dạng hex. Trả { data: { applied, status } }; tin trùng → applied: false.',
        errors: 'INVALID_SIGNATURE (401), WEBHOOK_EXPIRED (400), SHIPMENT_NOT_FOUND (404), SHIPPING_NOT_CONFIGURED (503)',
      },
    },
  },
  {
    tag: 'Người bán: shop', prefix: '/seller/shop',
    description: 'Hồ sơ shop đang hoạt động, đổi tài khoản ngân hàng',
    ops: {
      'get /': { summary: 'Shop của tôi', roles: 'SELLER' },
      'patch /': { summary: 'Sửa thông tin shop (đổi tên 30 ngày 1 lần), kèm ảnh logo / ảnh bìa nếu có', description: 'Gửi JSON, hoặc multipart/form-data khi kèm ảnh (trường file "logo", "cover", mỗi trường 1 ảnh). Cần ít nhất một trường hoặc một ảnh.', roles: 'SELLER', form: { schema: sellerShops.updateShopSchema, files: ['logo', 'cover'] }, errors: 'SHOP_NAME_EXISTS (409), SHOP_RENAME_TOO_SOON (422)' },
      'post /bank/otp': { summary: 'Gửi OTP đổi tài khoản ngân hàng', roles: 'SELLER', errors: 'BANK_UPDATE_TOO_SOON, WITHDRAWAL_PENDING (422), OTP_TOO_FREQUENT (429)' },
      'patch /bank': { summary: 'Đổi tài khoản ngân hàng (OTP + mật khẩu; khóa rút tiền 24 giờ)', roles: 'SELLER', body: sellerShops.updateBankSchema, errors: 'INVALID_PASSWORD, WITHDRAWAL_PENDING (422)' },
    },
  },
  {
    tag: 'Người bán: sản phẩm', prefix: '/seller/products',
    description: 'Quản lý sản phẩm, SKU, ảnh (Cloudinary)',
    ops: {
      'post /': { summary: 'Tạo sản phẩm kèm SKU và ảnh (1–9 ảnh)', roles: 'SELLER', form: { schema: shopProducts.createProductSchema, files: 'images', multiple: true }, status: 201, errors: 'CATEGORY_NOT_LEAF (422), SKU_CODE_EXISTS (409)' },
      'get /': { summary: 'Sản phẩm của shop', roles: 'SELLER', query: shopProducts.listOwnProductsQuerySchema },
      'get /:id': { summary: 'Chi tiết sản phẩm của shop', roles: 'SELLER', params: products.productIdParamSchema },
      'patch /:id': { summary: 'Sửa sản phẩm (ảnh mới gửi kèm)', roles: 'SELLER', params: products.productIdParamSchema, form: { schema: shopProducts.updateProductSchema, files: 'images', multiple: true } },
      'patch /:id/status': { summary: 'Ẩn / hiện sản phẩm', roles: 'SELLER', params: products.productIdParamSchema, body: shopProducts.productStatusSchema },
      'patch /:id/featured': { summary: 'Đặt / bỏ nổi bật (tối đa 10)', roles: 'SELLER', params: products.productIdParamSchema, body: shopProducts.featuredSchema },
      'delete /:id': { summary: 'Xóa mềm sản phẩm', roles: 'SELLER', params: products.productIdParamSchema, status: 204 },
      'post /:id/skus': { summary: 'Thêm SKU (kèm ảnh)', roles: 'SELLER', params: products.productIdParamSchema, form: { schema: shopProducts.createSkuSchema, files: 'image' }, status: 201 },
      'patch /:id/skus/:skuId': { summary: 'Sửa SKU (giá, tồn kho, ảnh)', roles: 'SELLER', params: shopProducts.skuIdParamSchema, form: { schema: shopProducts.updateSkuSchema, files: 'image' } },
    },
  },
  {
    tag: 'Người bán: danh mục shop', prefix: '/seller/shop-categories',
    description: 'Danh mục riêng của shop (tối đa 20), gắn / gỡ sản phẩm',
    ops: {
      'get /': { summary: 'Danh mục của shop', roles: 'SELLER' },
      'post /': { summary: 'Tạo danh mục', roles: 'SELLER', body: shopCategories.createShopCategorySchema, status: 201 },
      'patch /reorder': { summary: 'Sắp xếp lại thứ tự', roles: 'SELLER', body: shopCategories.reorderShopCategoriesSchema, errors: 'INVALID_ORDER (400)' },
      'patch /:id': { summary: 'Sửa danh mục', roles: 'SELLER', params: shopCategories.shopCategoryIdParamSchema, body: shopCategories.updateShopCategorySchema },
      'delete /:id': { summary: 'Xóa danh mục (sản phẩm không bị xóa)', roles: 'SELLER', params: shopCategories.shopCategoryIdParamSchema, status: 204 },
      'get /:id/products': { summary: 'Sản phẩm trong danh mục', roles: 'SELLER', params: shopCategories.shopCategoryIdParamSchema },
      'post /:id/products': { summary: 'Gắn sản phẩm vào danh mục', roles: 'SELLER', params: shopCategories.shopCategoryIdParamSchema, body: shopCategories.productIdsSchema },
      'delete /:id/products': { summary: 'Gỡ sản phẩm khỏi danh mục', roles: 'SELLER', params: shopCategories.shopCategoryIdParamSchema, body: shopCategories.productIdsSchema },
    },
  },
  {
    tag: 'Người bán: đơn hàng', prefix: '/seller/orders',
    description: 'Đơn con của shop (không thấy đơn chờ thanh toán)',
    ops: {
      'get /': { summary: 'Danh sách đơn con của shop', roles: 'SELLER', query: orders.listShopOrdersQuerySchema },
      'get /:id': { summary: 'Chi tiết đơn con (hoa hồng, tiền thực nhận, money_status)', roles: 'SELLER', params: orders.orderIdParamSchema },
      'patch /:id/confirm': { summary: 'Xác nhận đơn: PENDING → CONFIRMED', roles: 'SELLER', params: orders.orderIdParamSchema, errors: 'ORDER_NOT_CONFIRMABLE (422), ORDER_STATUS_CHANGED (409)' },
      'patch /:id/ship': { summary: 'Giao cho đơn vị vận chuyển: CONFIRMED → SHIPPING, sinh mã vận đơn', roles: 'SELLER', params: orders.orderIdParamSchema, errors: 'ORDER_NOT_SHIPPABLE (422), ORDER_STATUS_CHANGED (409)' },
      'patch /:id/cancel': { summary: 'Hủy đơn (bắt buộc lý do; đã thanh toán thì tự hoàn tiền)', roles: 'SELLER', params: orders.orderIdParamSchema, body: orders.cancelReasonSchema, errors: 'ORDER_NOT_CANCELLABLE (422)' },
    },
  },
  {
    tag: 'Người bán: voucher', prefix: '/seller/vouchers',
    description: 'Voucher shop (người bán chịu khoản giảm)',
    ops: voucherOps('SELLER'),
  },
  {
    tag: 'Người bán: ví và rút tiền', prefix: '/seller',
    description: 'Số dư tạm giữ / khả dụng, lịch sử bút toán, lệnh rút tiền',
    ops: {
      'get /wallet': { summary: 'Số dư, hạn mức rút hôm nay, phí lần tới, khóa rút', roles: 'SELLER' },
      'get /wallet/transactions': { summary: 'Lịch sử bút toán (mới nhất trước)', roles: 'SELLER', query: wallet.listTransactionsQuerySchema },
      'get /withdrawals': { summary: 'Danh sách lệnh rút', roles: 'SELLER', query: wallet.listWithdrawalsQuerySchema },
      'post /withdrawals': {
        summary: 'Gửi lệnh rút tiền (trừ khả dụng ngay)', roles: 'SELLER', body: wallet.createWithdrawalSchema, idempotency: true, status: 201,
        description: `Lần đầu mỗi tháng miễn phí, từ lần 2 phí ${env.WITHDRAWAL_FEE}đ; hạn mức ${env.WITHDRAWAL_DAILY_LIMIT}đ / ngày; khóa 24 giờ sau khi đổi tài khoản ngân hàng.`,
        errors: 'BANK_ACCOUNT_MISSING, BANK_RECENTLY_CHANGED, INSUFFICIENT_BALANCE, DAILY_LIMIT_EXCEEDED (422)',
      },
      'get /withdrawals/:id': { summary: 'Chi tiết lệnh rút', roles: 'SELLER', params: wallet.withdrawalIdParamSchema, errors: 'WITHDRAWAL_NOT_FOUND (404)' },
      'patch /withdrawals/:id/cancel': { summary: 'Hủy lệnh đang chờ (trả lại tiền và phí)', roles: 'SELLER', params: wallet.withdrawalIdParamSchema, errors: 'WITHDRAWAL_NOT_PENDING (422), WITHDRAWAL_STATUS_CHANGED (409)' },
    },
  },
  {
    tag: 'Admin: danh mục sàn', prefix: '/admin/categories',
    description: 'Thêm, sửa, xóa loại mặt hàng của sàn',
    ops: {
      'post /': { summary: 'Thêm danh mục (tối đa 3 cấp)', roles: 'ADMIN', body: categories.createCategorySchema, status: 201, errors: 'CATEGORY_EXISTS (409), MAX_LEVEL_EXCEEDED (422)' },
      'patch /:id': { summary: 'Sửa danh mục (tên, hoa hồng)', roles: 'ADMIN', params: categories.idParamSchema, body: categories.updateCategorySchema },
      'delete /:id': { summary: 'Xóa danh mục', roles: 'ADMIN', params: categories.idParamSchema, status: 204, errors: 'CATEGORY_HAS_CHILDREN, CATEGORY_HAS_PRODUCTS (422)' },
    },
  },
  {
    tag: 'Admin: shop', prefix: '/admin/shops',
    description: 'Duyệt, từ chối, khóa, mở khóa shop (gửi email cho chủ shop)',
    ops: {
      'get /': { summary: 'Danh sách shop', roles: 'ADMIN', query: adminShops.listShopsQuerySchema },
      'get /:id': { summary: 'Hồ sơ shop (CCCD chỉ hiện số đã che)', roles: 'ADMIN', params: adminShops.shopIdParamSchema },
      'get /:id/identity': { summary: 'Số CCCD đầy đủ của chủ shop (giải mã)', roles: 'ADMIN', params: adminShops.shopIdParamSchema, errors: 'IDENTITY_NOT_FOUND (404)' },
      'get /:id/identity/:side': { summary: 'Ảnh CCCD đã giải mã, side = front hoặc back (trả nội dung ảnh)', roles: 'ADMIN', params: adminShops.shopIdParamSchema, errors: 'IDENTITY_NOT_FOUND (404)' },
      'patch /:id/approve': { summary: 'Duyệt shop (chủ shop thành SELLER)', roles: 'ADMIN', params: adminShops.shopIdParamSchema, errors: 'SHOP_NOT_PENDING (422)' },
      'patch /:id/reject': { summary: 'Từ chối (bắt buộc lý do)', roles: 'ADMIN', params: adminShops.shopIdParamSchema, body: adminShops.reasonSchema, errors: 'SHOP_NOT_PENDING (422)' },
      'patch /:id/lock': { summary: 'Khóa shop (bắt buộc lý do)', roles: 'ADMIN', params: adminShops.shopIdParamSchema, body: adminShops.reasonSchema, errors: 'SHOP_NOT_ACTIVE (422)' },
      'patch /:id/unlock': { summary: 'Mở khóa shop', roles: 'ADMIN', params: adminShops.shopIdParamSchema, errors: 'SHOP_NOT_LOCKED (422)' },
    },
  },
  {
    tag: 'Admin: sản phẩm', prefix: '/admin/products',
    description: 'Kiểm duyệt sản phẩm',
    ops: {
      'get /': { summary: 'Danh sách sản phẩm toàn sàn', roles: 'ADMIN', query: adminProducts.adminListProductsQuerySchema },
      'get /:id': { summary: 'Chi tiết sản phẩm', roles: 'ADMIN', params: products.productIdParamSchema },
      'patch /:id/ban': { summary: 'Cấm sản phẩm (bắt buộc lý do, gửi email)', roles: 'ADMIN', params: products.productIdParamSchema, body: adminProducts.banReasonSchema },
      'patch /:id/unban': { summary: 'Gỡ cấm (về HIDDEN)', roles: 'ADMIN', params: products.productIdParamSchema },
    },
  },
  {
    tag: 'Admin: đơn hàng và hoàn tiền', prefix: '/admin/orders',
    description: 'Xem đơn toàn sàn, duyệt / từ chối / thử lại hoàn tiền',
    ops: {
      'get /': { summary: 'Đơn con toàn sàn (lọc trạng thái, hoàn tiền; tìm mã đơn / email)', roles: 'ADMIN', query: orders.listAllOrdersQuerySchema },
      'get /:id': { summary: 'Chi tiết đơn tổng (thanh toán, hoàn tiền, voucher)', roles: 'ADMIN', params: orders.orderIdParamSchema },
      'patch /sub-orders/:id/refund/approve': { summary: 'Duyệt yêu cầu hoàn tiền của người mua và gọi VNPay', roles: 'ADMIN', params: orders.orderIdParamSchema, errors: 'REFUND_NOT_REQUESTED (422), REFUND_STATUS_CHANGED (409)' },
      'patch /sub-orders/:id/refund/reject': { summary: 'Từ chối hoàn tiền (bắt buộc lý do)', roles: 'ADMIN', params: orders.orderIdParamSchema, body: orders.cancelReasonSchema, errors: 'REFUND_NOT_REQUESTED (422)' },
      'patch /sub-orders/:id/refund/retry': { summary: 'Gọi lại VNPay cho đơn hoàn tiền thất bại', roles: 'ADMIN', params: orders.orderIdParamSchema, errors: 'REFUND_NOT_RETRYABLE (422)' },
    },
  },
  {
    tag: 'Admin: voucher sàn', prefix: '/admin/vouchers',
    description: 'Voucher sàn (sàn chịu khoản giảm)',
    ops: voucherOps('ADMIN'),
  },
  {
    tag: 'Admin: lệnh rút tiền', prefix: '/admin/withdrawals',
    description: 'Chuyển khoản thủ công bên ngoài hệ thống rồi đánh dấu, hoặc từ chối (gửi email cho chủ shop)',
    ops: {
      'get /': { summary: 'Lệnh rút toàn sàn (chờ chuyển khoản: cũ nhất trước)', roles: 'ADMIN', query: wallet.adminListWithdrawalsQuerySchema },
      'get /:id': { summary: 'Chi tiết lệnh rút (số tài khoản đầy đủ, bút toán)', roles: 'ADMIN', params: wallet.withdrawalIdParamSchema },
      'patch /:id/paid': { summary: 'Đánh dấu đã chuyển khoản', roles: 'ADMIN', params: wallet.withdrawalIdParamSchema, body: wallet.markPaidSchema, errors: 'WITHDRAWAL_NOT_PENDING (422), WITHDRAWAL_STATUS_CHANGED (409)' },
      'patch /:id/reject': { summary: 'Từ chối (trả lại tiền và phí)', roles: 'ADMIN', params: wallet.withdrawalIdParamSchema, body: wallet.rejectWithdrawalSchema, errors: 'WITHDRAWAL_NOT_PENDING (422)' },
    },
  },
  {
    tag: 'Admin: đánh giá', prefix: '/admin/reviews',
    description: 'Xem mọi đánh giá, ẩn đánh giá vi phạm (bắt buộc lý do), hiện lại',
    ops: {
      'get /': { summary: 'Danh sách đánh giá (lọc trạng thái, số sao, tên sản phẩm)', roles: 'ADMIN', query: reviews.adminListReviewsQuerySchema },
      'patch /:id/hide': { summary: 'Ẩn đánh giá (tính lại điểm sản phẩm)', roles: 'ADMIN', params: reviews.reviewIdParamSchema, body: reviews.hideReviewSchema, errors: 'REVIEW_NOT_FOUND (404), REVIEW_NOT_VISIBLE (422)' },
      'patch /:id/unhide': { summary: 'Hiện lại đánh giá đã ẩn', roles: 'ADMIN', params: reviews.reviewIdParamSchema, errors: 'REVIEW_NOT_FOUND (404), REVIEW_NOT_HIDDEN (422)' },
    },
  },
];

// Người bán (/seller/vouchers) và admin (/admin/vouchers) dùng chung một bộ API, khác chủ sở hữu
function voucherOps(roles: string): Record<string, Op> {
  return {
    'get /': { summary: 'Danh sách voucher (lọc sắp / đang / đã kết thúc, tìm mã / tên)', roles, query: vouchers.listVouchersQuerySchema },
    'post /': { summary: 'Tạo voucher', roles, body: vouchers.createVoucherSchema, status: 201, errors: 'VOUCHER_CODE_EXISTS (409)' },
    'get /:id': { summary: 'Chi tiết voucher (đã dùng, còn lại)', roles, params: vouchers.voucherIdParamSchema, errors: 'VOUCHER_NOT_FOUND (404)' },
    'patch /:id': { summary: 'Sửa voucher (đang diễn ra: chỉ tên, tăng lượt, gia hạn)', roles, params: vouchers.voucherIdParamSchema, body: vouchers.updateVoucherSchema, errors: 'VOUCHER_FIELD_LOCKED, VOUCHER_ENDED (422), VOUCHER_STATUS_CHANGED (409)' },
    'patch /:id/end': { summary: 'Kết thúc sớm voucher đang diễn ra', roles, params: vouchers.voucherIdParamSchema, errors: 'VOUCHER_NOT_ONGOING (422)' },
    'delete /:id': { summary: 'Xóa voucher chưa bắt đầu', roles, params: vouchers.voucherIdParamSchema, status: 204, errors: 'VOUCHER_NOT_DELETABLE (422)' },
  };
}

// ======================================================================
// Chuyển danh sách trên thành tài liệu OpenAPI
// ======================================================================

type Json = Record<string, unknown>;

// Bỏ các giới hạn mặc định của JavaScript (±2^53) cho gọn tài liệu
function tidy(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(tidy);
  if (node && typeof node === 'object') {
    const out: Json = {};
    for (const [k, v] of Object.entries(node)) {
      if ((k === 'maximum' || k === 'minimum') && Math.abs(v as number) === Number.MAX_SAFE_INTEGER) continue;
      out[k] = tidy(v);
    }
    return out;
  }
  return node;
}

function toSchema(schema: z.ZodType): Json {
  const json = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as Json;
  delete json.$schema;
  return tidy(json) as Json;
}

function parameters(schema: AnyObject | undefined, where: 'path' | 'query') {
  if (!schema) return [];
  const json = toSchema(schema) as { properties?: Record<string, Json>; required?: string[] };
  return Object.entries(json.properties ?? {}).map(([name, s]) => ({
    name, in: where, required: where === 'path' || (json.required ?? []).includes(name), schema: s,
  }));
}

// multipart/form-data: trường là object / mảng phải gửi dạng chuỗi JSON (multer chỉ nhận chuỗi)
function formSchema(form: NonNullable<Op['form']>) {
  const json = toSchema(form.schema) as { properties?: Record<string, Json>; required?: string[] };
  const properties: Record<string, Json> = {};
  for (const [name, s] of Object.entries(json.properties ?? {})) {
    properties[name] = s.type === 'object' || s.type === 'array'
      ? { type: 'string', description: `Chuỗi JSON. Cấu trúc: ${JSON.stringify(s)}` }
      : s;
  }
  for (const field of Array.isArray(form.files) ? form.files : [form.files]) {
    properties[field] = form.multiple
      ? { type: 'array', items: { type: 'string', format: 'binary' }, description: 'Ảnh JPG / PNG / WebP' }
      : { type: 'string', format: 'binary', description: 'Ảnh JPG / PNG / WebP' };
  }
  return { type: 'object', properties, required: json.required };
}

const errorRef = (description: string) => ({
  description, content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
});

function operation(group: Group, method: string, path: string, op: Op) {
  const parametersList: Json[] = [...parameters(op.params, 'path'), ...parameters(op.query, 'query')];
  if (op.idempotency) parametersList.push({ $ref: '#/components/parameters/IdempotencyKey' });
  if (op.signature) parametersList.push({ $ref: '#/components/parameters/ShippingSignature' });

  const lines = [op.description, op.roles && `**Quyền:** ${op.roles}`, op.errors && `**Lỗi nghiệp vụ hay gặp:** ${op.errors}`].filter(Boolean);
  const status = op.status ?? 200;
  const responses: Json = {
    [status]: status === 204
      ? { description: 'Thành công, không có nội dung' }
      : { description: 'Thành công', content: { 'application/json': { schema: { $ref: '#/components/schemas/DataResponse' } } } },
  };
  if (op.params || op.query || op.body || op.form || op.idempotency) responses[400] = errorRef('Dữ liệu sai hình thức (VALIDATION_ERROR kèm details)');
  if (op.roles) {
    responses[401] = errorRef('Chưa đăng nhập hoặc token hết hạn');
    responses[403] = errorRef('Không đủ quyền / shop chưa hoạt động');
  }
  if (op.params) responses[404] = errorRef('Không tìm thấy (kể cả dữ liệu của người khác)');
  if (method !== 'get') responses[429] = errorRef('Gửi quá nhiều yêu cầu (TOO_MANY_REQUESTS); chờ theo header Retry-After (giây)');
  responses.default = errorRef('Lỗi khác (409 dữ liệu vừa thay đổi, 422 vi phạm quy tắc nghiệp vụ, 500)');

  return {
    tags: [group.tag],
    summary: op.summary,
    ...(lines.length && { description: lines.join('\n\n') }),
    operationId: `${method}${path.replace(/[{}]/g, '').replace(/[/-](\w)/g, (_, c: string) => c.toUpperCase())}`,
    security: op.roles ? [{ bearerAuth: [] }] : [], // [] = công khai, không cần token
    ...(parametersList.length && { parameters: parametersList }),
    ...(op.body && { requestBody: { required: true, content: { 'application/json': { schema: toSchema(op.body) } } } }),
    ...(op.form && { requestBody: { required: true, content: { 'multipart/form-data': { schema: formSchema(op.form) } } } }),
    responses,
  };
}

// Danh sách "PHƯƠNG THỨC /api/v1/..." (dùng cho kiểm tra tài liệu khớp với route)
export function documentedRoutes() {
  return groups.flatMap((g) => Object.keys(g.ops).map((key) => {
    const [method, sub] = key.split(' ');
    return `${method.toUpperCase()} /api/v1${(g.prefix + (sub === '/' ? '' : sub)) || '/'}`;
  }));
}

export function buildOpenApiDocument() {
  const paths: Record<string, Json> = {};
  for (const group of groups) {
    for (const [key, op] of Object.entries(group.ops)) {
      const [method, sub] = key.split(' ');
      const path = (group.prefix + (sub === '/' ? '' : sub)).replace(/:(\w+)/g, '{$1}');
      paths[path] ??= {};
      paths[path][method] = operation(group, method, path, op);
    }
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'Backend sàn thương mại điện tử thời trang',
      version: '1.0.0',
      description: [
        'Sàn nhiều người bán: đặt hàng tách đơn theo shop, thanh toán VNPay sandbox, voucher, giao hàng (đơn vị vận chuyển giả lập), ví người bán.',
        'Đăng nhập ở **POST /auth/login**, bấm **Authorize** và dán `accessToken`.',
        'Mọi lỗi có dạng `{ "error": { "code", "message" } }`. 400: sai hình thức; 401: chưa đăng nhập; 403: không đủ quyền; 404: không tìm thấy; 409: trùng / vừa bị thay đổi; 422: vi phạm quy tắc nghiệp vụ; 429: gọi quá nhiều.',
        'Giới hạn số request: mọi API ghi dữ liệu (POST / PUT / PATCH / DELETE) tối đa 60 lần mỗi phút cho mỗi người dùng (chưa đăng nhập thì tính theo IP); đăng ký, đăng nhập, OTP, quên mật khẩu tối đa 20 lần mỗi 15 phút cho mỗi IP. Vượt quá trả 429 `TOO_MANY_REQUESTS` kèm header `Retry-After`; mọi phản hồi của API ghi có `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`.',
      ].join('\n\n'),
    },
    servers: [{ url: '/api/v1' }],
    tags: groups.map((g) => ({ name: g.tag, description: g.description })).filter((t, i, all) => all.findIndex((x) => x.name === t.name) === i),
    paths,
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'accessToken lấy từ POST /auth/login (hết hạn sau 15 phút)' },
      },
      parameters: {
        IdempotencyKey: {
          name: 'Idempotency-Key', in: 'header', required: true,
          schema: { type: 'string', pattern: '^[A-Za-z0-9_-]{8,100}$' },
          description: 'Mỗi lần bấm một key mới; gửi lại cùng key → trả lại kết quả cũ (header Idempotent-Replayed: true)',
        },
        ShippingSignature: {
          name: 'X-Signature', in: 'header', required: true,
          schema: { type: 'string', pattern: '^[0-9a-f]{64}$' },
          description: 'HMAC-SHA256 dạng hex của "tracking_code|status|reason|timestamp"',
        },
      },
      schemas: {
        Error: {
          type: 'object',
          properties: {
            error: {
              type: 'object',
              properties: {
                code: { type: 'string', description: 'Mã lỗi, vd VALIDATION_ERROR, ORDER_NOT_FOUND, INSUFFICIENT_STOCK' },
                message: { type: 'string', description: 'Thông báo tiếng Việt' },
                details: { description: 'Chỉ có ở lỗi 400 VALIDATION_ERROR: danh sách trường sai' },
              },
              required: ['code', 'message'],
            },
          },
        },
        DataResponse: {
          type: 'object',
          properties: {
            data: { type: ['object', 'array'], description: 'Dữ liệu trả về (API danh sách: mảng)' },
            meta: { $ref: '#/components/schemas/Pagination' },
          },
        },
        Pagination: {
          type: 'object', description: 'Chỉ có ở API danh sách',
          properties: { page: { type: 'integer' }, limit: { type: 'integer' }, total: { type: 'integer' }, total_pages: { type: 'integer' } },
        },
      },
    },
  };
}
