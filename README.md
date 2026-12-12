# Backend sàn thương mại điện tử thời trang

Backend cho sàn thương mại điện tử thời trang nhiều người bán.
Công nghệ: Express.js 5, TypeScript, PostgreSQL 16 (Prisma ORM), Redis 7, Zod, Nodemailer (Gmail SMTP), Cloudinary (lưu ảnh), Multer (nhận file tải lên).

## Yêu cầu

- Node.js 22 LTS, Yarn 1.22
- Docker Desktop (đã bật WSL 2)

## Cài đặt lần đầu

```bash
# 1. Cài thư viện
yarn install

# 2. Tạo file cấu hình từ file mẫu, sau đó mở .env và điền giá trị thật
copy .env.example .env

# 3. Khởi động PostgreSQL và Redis
docker compose up -d

# 4. Tạo bảng trong CSDL theo các migration
yarn prisma migrate deploy

# 5. Tạo tài khoản admin (lấy từ ADMIN_EMAIL, ADMIN_PASSWORD trong .env)
#    Chạy lại lệnh này sẽ cập nhật mật khẩu admin theo .env
yarn prisma db seed

# 6. Chạy server
yarn dev
```

Kiểm tra: mở http://localhost:3000/health

## Lệnh hằng ngày

| Lệnh | Tác dụng |
|---|---|
| `docker compose up -d` | Bật PostgreSQL và Redis |
| `yarn dev` | Chạy server, tự khởi động lại khi sửa code |
| `docker compose stop` | Tắt PostgreSQL và Redis (dữ liệu vẫn giữ) |

## Docker

| Lệnh | Tác dụng |
|---|---|
| `docker compose ps` | Xem trạng thái các container |
| `docker compose logs -f postgres` | Xem log PostgreSQL |
| `docker compose down` | Xóa container (dữ liệu vẫn giữ trong volume) |
| `docker compose down -v` | ⚠️ Xóa container **và toàn bộ dữ liệu** |

## Prisma (cơ sở dữ liệu)

| Lệnh | Tác dụng |
|---|---|
| `yarn prisma migrate dev --name <ten>` | Sau khi sửa `schema.prisma`: tạo migration mới và áp dụng vào CSDL |
| `yarn prisma migrate deploy` | Áp dụng các migration có sẵn (máy mới, server thật) |
| `yarn prisma generate` | Sinh lại Prisma Client |
| `yarn prisma db seed` | Tạo dữ liệu ban đầu (tài khoản admin) |
| `yarn seed:demo` | Tạo dữ liệu mẫu để demo: 10 shop × 10 sản phẩm, voucher, 6 khách, 60 đơn, đánh giá (xem mục Dữ liệu mẫu) |
| `yarn prisma studio` | Mở giao diện web xem dữ liệu |
| `yarn prisma migrate reset` | ⚠️ Xóa sạch CSDL, chạy lại toàn bộ migration và seed |

Quy tắc: chỉ thay đổi cấu trúc bảng qua `schema.prisma` và migration, không sửa trực tiếp trong CSDL.

## Dữ liệu mẫu (demo)

```
yarn seed:demo
```

- Cần PostgreSQL, Redis đang chạy và `.env` đủ `CLOUDINARY_*`, `SHIPPING_WEBHOOK_SECRET`. Máy cần có mạng: ảnh lấy từ Unsplash (miễn phí theo Unsplash License) và tải lên Cloudinary vào thư mục `fashion/demo`.
- Tạo 10 shop đã duyệt (mỗi shop 10 sản phẩm, voucher shop, danh mục shop, 3 sản phẩm nổi bật), 6 khách hàng và 60 đơn COD: 45 hoàn tất (kèm đánh giá), 5 chờ xác nhận, 4 đã xác nhận, 3 đang giao, 3 đã giao.
- Đơn hàng đi qua đúng các hàm nghiệp vụ (giỏ, đặt hàng, shop xác nhận, giao, đơn vị vận chuyển báo đã giao, người mua xác nhận, đánh giá), nên tồn kho, lượt bán, ví người bán và điểm đánh giá khớp như dùng thật.
- Loại mặt hàng: dùng lại loại cùng tên nếu đã có, chưa có thì tạo (hoa hồng 5%).
- Tài khoản mẫu có email đuôi `@fmtlu.test`, mật khẩu chung `Demo@2026` (chỉ dùng để demo). Người bán: `seller-hamoc@fmtlu.test`... Khách: `khach-an@fmtlu.test`...
- Chạy lại: xóa toàn bộ dữ liệu mẫu cũ (tài khoản `@fmtlu.test`, shop, sản phẩm, đơn của họ, ảnh trong `fashion/demo`) rồi tạo lại. Dữ liệu thật không bị đụng tới. Nếu tài khoản thật có đơn mua cùng lúc shop mẫu và shop thật, script dừng và báo mã đơn.
- Dữ liệu nằm trong `prisma/demo/demo-data.ts`.

## Build và kiểm tra

| Lệnh | Tác dụng |
|---|---|
| `yarn typecheck` | Kiểm tra lỗi kiểu TypeScript |
| `yarn build` | Biên dịch ra thư mục `dist/` |
| `yarn start` | Chạy bản đã build |

## Biến môi trường

Xem `.env.example`. Không đưa file `.env` lên Git. Máy phát triển và máy chủ thật dùng **các giá trị bí mật khác nhau**.

| Biến | Bắt buộc | Ý nghĩa |
|---|---|---|
| `DATABASE_URL` | Có | Chuỗi kết nối PostgreSQL (Docker dùng cổng 5433) |
| `REDIS_URL` | Có | Chuỗi kết nối Redis |
| `JWT_SECRET` | Có | Chuỗi bí mật ký access token, tối thiểu 32 ký tự |
| `JWT_EXPIRES_IN` | Không (mặc định `15m`) | Thời hạn access token |
| `REFRESH_TOKEN_TTL_DAYS` | Không (mặc định `7`) | Thời hạn refresh token (ngày) |
| `PORT` | Không (mặc định `3000`) | Cổng chạy server |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Khi chạy seed | Tài khoản admin hệ thống |
| `SMTP_USER`, `SMTP_PASS` | Không | Gmail và App Password 16 ký tự để gửi email |
| `SMTP_HOST`, `SMTP_PORT` | Không (mặc định `smtp.gmail.com`, `465`) | Máy chủ gửi thư; mạng chặn cổng 465 thì dùng `587` |
| `MAIL_FROM` | Không | Tên và địa chỉ người gửi, ví dụ `"Fashion Market <abc@gmail.com>"` |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Có | Tài khoản Cloudinary lưu ảnh sản phẩm (trang Dashboard của Cloudinary) |
| `ORDER_PAYMENT_TIMEOUT_MINUTES` | Không (mặc định `15`) | Thời hạn thanh toán đơn VNPAY (phút), quá hạn thì tự hủy. Khi kiểm thử có thể đặt `1` |
| `SHIPPING_FEE` | Không (mặc định `30000`) | Phí ship cố định mỗi đơn con (đồng), dùng tới khi có mô-đun vận chuyển |
| `VNP_TMN_CODE`, `VNP_HASH_SECRET` | Khi dùng VNPay | Mã website và chuỗi bí mật ký dữ liệu, trong email đăng ký sandbox VNPay. Bỏ trống thì tạo link thanh toán báo 503 |
| `VNP_URL` | Không (mặc định URL sandbox) | Trang thanh toán của VNPay |
| `VNP_RETURN_URL` | Không (mặc định `http://localhost:3000/api/v1/payments/vnpay/return`) | Nơi VNPay chuyển trình duyệt người mua về sau khi thanh toán |
| `VNP_API_URL` | Không (mặc định URL sandbox `merchant_webapi`) | API hoàn tiền của VNPay |
| `SHIPPING_WEBHOOK_SECRET` | Khi dùng giao hàng | Chuỗi bí mật (tối thiểu 16 ký tự, tự đặt) để kiểm chữ ký webhook của đơn vị vận chuyển. Bỏ trống thì webhook báo 503 |
| `WITHDRAWAL_FEE`, `WITHDRAWAL_DAILY_LIMIT`, `WITHDRAWAL_MIN_AMOUNT` | Không (mặc định `5000`, `50000000`, `50000`) | Rút tiền của người bán (đồng): phí từ lần thứ 2 trong tháng, hạn mức mỗi ngày của một shop, số tiền tối thiểu mỗi lần |
| `AUTO_COMPLETE_DAYS` | Không (mặc định `3`) | Số ngày sau khi giao thành công thì tự hoàn tất đơn nếu người mua không bấm "Đã nhận hàng". Khi kiểm thử có thể đặt số nhỏ, vd `0.001` (khoảng 1,5 phút) |

### Gửi email (OTP)

- **Chưa khai báo** `SMTP_USER`, `SMTP_PASS`: khi phát triển, server không gửi thư mà in nội dung (có mã OTP) ra terminal. Khi chạy production thì báo lỗi.
- **Gửi Gmail thật:** bật Xác minh 2 bước cho Gmail → tạo Mật khẩu ứng dụng tại myaccount.google.com/apppasswords → điền vào `SMTP_USER`, `SMTP_PASS` (bỏ dấu cách) → khởi động lại `yarn dev`.

## Cấu trúc thư mục

```
src/
├── config/        Đọc và kiểm tra biến môi trường (env.ts)
├── lib/           Prisma, Redis, JWT, gửi email (mailer), mã OTP (otp), slug và chuỗi tìm kiếm, Cloudinary,
│                  hàng đợi BullMQ (queue), chống gửi trùng yêu cầu (idempotency), VNPay: ký, kiểm chữ ký, hoàn tiền (vnpay),
│                  đơn vị vận chuyển giả lập: mã vận đơn, ký webhook (shipping)
├── docs/          Tài liệu API: openapi.ts (sinh OpenAPI từ Zod schema), docs.routes.ts (Swagger UI ở /api-docs)
├── middlewares/   Xác thực, phân quyền, kiểm tra shop đang hoạt động, nhận file tải lên, xử lý lỗi
├── modules/       Mỗi mô-đun: routes, controller, service, schema. File ở gốc mô-đun là phần công khai;
│                  thư mục con admin/ (quản trị) và shop/ (người bán; riêng shops/ dùng seller/) có route riêng
│   ├── auth/        Đăng ký, đăng nhập, token, xác thực email, quên mật khẩu
│   ├── categories/  Danh mục sàn (gốc: xem cây công khai; admin/: thêm, sửa, xóa) và danh mục shop (shop/)
│   ├── shops/       Gốc: trang shop công khai; seller/: đăng ký, hồ sơ, đổi tên, đổi ngân hàng; admin/: duyệt, khóa
│   ├── products/    Gốc: tìm kiếm, xem sản phẩm công khai; shop/: người bán quản lý sản phẩm, SKU, ảnh; admin/: kiểm duyệt
│   ├── cart/        Giỏ hàng của người mua (CUSTOMER, SELLER)
│   ├── orders/      Gốc: người mua đặt hàng, xem, hủy, xác nhận đã nhận; shop/: người bán xác nhận, giao, hủy;
│                    admin/: xem toàn sàn; order-expiry.job.ts: tự hủy đơn VNPAY quá hạn thanh toán;
│                    order-complete.job.ts: tự hoàn tất đơn đã giao quá thời gian chờ
│   ├── payments/    Thanh toán VNPay (tạo link, IPN, Return URL) và hoàn tiền (refunds.service.ts)
│   ├── shipping/    Webhook của đơn vị vận chuyển (giả lập): giao thành công, giao thất bại
│   ├── wallet/      Ví người bán: wallet.common.ts (sổ cái, ghi bút toán); shop/: số dư, lịch sử, rút tiền;
│                    admin/: xử lý lệnh rút
│   ├── reviews/     Đánh giá sản phẩm: người mua viết (đơn đã hoàn tất), công khai theo sản phẩm;
│                    reviews.common.ts: tính lại điểm sản phẩm; admin/: ẩn / hiện đánh giá
│   └── vouchers/    Gốc: voucher shop (/seller/vouchers), voucher sàn (/admin/vouchers), xem công khai;
│                    vouchers.common.ts: tính tiền giảm, dùng / trả lượt khi đặt và hủy đơn
└── routes/        Gom route: index (/api/v1), admin (/admin), seller (/seller)
prisma/            schema.prisma, migrations, seed.ts, seed-demo.ts + demo/ (dữ liệu mẫu)
postman/           Bộ request kiểm thử API
```

Các nhóm route:
- `/admin/...`: kiểm tra đăng nhập và quyền ADMIN một lần cho cả nhóm.
- `/seller/...`: kiểm tra đăng nhập, quyền SELLER và shop đang ACTIVE; `id_shop` lấy từ server, không nhận từ client.
- `/cart/...`, `/orders/...`: kiểm tra đăng nhập và quyền CUSTOMER hoặc SELLER; `id_user` lấy từ token, không nhận từ client.

## Tài liệu API (Swagger)

Chạy `yarn dev` rồi mở **http://localhost:3000/api-docs** (chỉ bật khi `NODE_ENV` khác `production`).

- Đăng nhập bằng `POST /auth/login`, bấm **Authorize**, dán `accessToken` để gọi thử các API cần đăng nhập.
- Tài liệu dạng JSON: `http://localhost:3000/api-docs/openapi.json` (import được vào Postman).
- Body, query, tham số đường dẫn **sinh tự động từ Zod schema** dùng để kiểm tra dữ liệu (`z.toJSONSchema`), nên luôn khớp với code. Mô tả, quyền, mã lỗi hay gặp khai báo ở `src/docs/openapi.ts`; thêm API mới thì thêm một dòng vào đó.

## Định dạng lỗi

Mọi lỗi trả về dạng:

```json
{ "error": { "code": "SHOP_EXISTS", "message": "Tài khoản đã đăng ký gian hàng" } }
```

| Mã HTTP | Khi nào |
|---|---|
| 400 | Dữ liệu sai hình thức (`VALIDATION_ERROR`, kèm `details`), JSON hỏng (`INVALID_JSON`), file tải lên không hợp lệ (`INVALID_FILE_TYPE`, `FILE_TOO_LARGE`, `TOO_MANY_FILES`, `NO_FILES`) |
| 401 | Chưa đăng nhập, token sai hoặc hết hạn, sai email/mật khẩu |
| 403 | Không đủ quyền, tài khoản bị khóa, email chưa xác thực, shop chưa được duyệt |
| 404 | Không tìm thấy |
| 409 | Trùng dữ liệu đã có (email, shop, tên shop, loại mặt hàng, mã SKU, biến thể cùng size và màu), hoặc dữ liệu vừa bị thay đổi bởi người khác |
| 422 | Đúng hình thức nhưng vi phạm quy tắc nghiệp vụ (OTP sai/hết hạn, chưa đủ 30 ngày để đổi, duyệt shop không ở trạng thái chờ, quá 3 cấp loại mặt hàng...) |
| 429 | Gọi quá nhiều lần (gửi OTP liên tục, nhập sai OTP quá 5 lần) |
| 500 | Lỗi hệ thống không lường trước |

## API hiện có

Tất cả có tiền tố `/api/v1`. Đường dẫn không tồn tại trả 404 `NOT_FOUND`.

### Xác thực

| Phương thức | Đường dẫn | Quyền | Chức năng |
|---|---|---|---|
| POST | /auth/register | Công khai | Đăng ký, tự gửi mã OTP về email |
| POST | /auth/email/verify | Công khai | Nhập `{ email, otp }` để xác thực email |
| POST | /auth/email/send-otp | Công khai | Gửi lại mã OTP (`{ email }`), tối đa 1 lần/phút |
| POST | /auth/login | Công khai | Đăng nhập (email phải đã xác thực), trả access token + refresh token |
| POST | /auth/refresh | Công khai | Đổi refresh token lấy cặp token mới |
| POST | /auth/logout | Công khai | Hủy refresh token |
| GET | /auth/me | Đã đăng nhập | Thông tin tài khoản |
| POST | /auth/password/forgot | Công khai | Quên mật khẩu: gửi mã OTP về email (`{ email }`), luôn trả cùng thông báo |
| POST | /auth/password/reset | Công khai | Đặt lại mật khẩu (`{ email, otp, new_password }`), đăng xuất mọi thiết bị, gửi email thông báo |

Mã OTP: 6 chữ số, hiệu lực 5 phút, sai tối đa 5 lần. Chưa xác thực email thì đăng nhập trả 403 `EMAIL_NOT_VERIFIED`.

Đăng ký bắt buộc số điện thoại di động Việt Nam (10 số bắt đầu bằng 0, nhận cả `+84...` và tự đổi về `0...`). Mã OTP đặt lại mật khẩu tách riêng với mã xác thực email; tài khoản chưa xác thực email hoặc bị khóa không nhận được mã.

### Loại mặt hàng của sàn

| Phương thức | Đường dẫn | Quyền | Chức năng |
|---|---|---|---|
| GET | /categories | Công khai | Cây loại mặt hàng (tối đa 3 cấp) |
| POST | /admin/categories | ADMIN | Thêm loại mặt hàng |
| PATCH | /admin/categories/:id | ADMIN | Sửa tên, tỷ lệ hoa hồng |
| DELETE | /admin/categories/:id | ADMIN | Xóa (không xóa được khi còn loại con hoặc còn sản phẩm) |

Không thêm được loại con vào loại mặt hàng đang có sản phẩm, vì sản phẩm chỉ gắn vào loại cấp cuối.

### Shop

| Phương thức | Đường dẫn | Quyền | Chức năng |
|---|---|---|---|
| POST | /shops | CUSTOMER | Đăng ký mở shop (thông tin shop, mã số thuế, tài khoản ngân hàng), trạng thái PENDING |
| GET | /shops/info | Đã đăng nhập | Xem shop của mình, kể cả khi chưa duyệt (kèm lý do từ chối / khóa nếu có) |
| PATCH | /shops/info | CUSTOMER | Sửa hồ sơ đăng ký khi đang chờ duyệt; nếu đang bị từ chối thì sửa xong tự gửi lại (về PENDING) |
| GET | /shops/:slug | Công khai | Trang công khai của shop (chỉ shop ACTIVE, không lộ số dư, ngân hàng): logo, ảnh bìa, `stats` (số sản phẩm đang bán, tổng lượt bán, điểm đánh giá trung bình, số đánh giá) |
| GET | /seller/shop | SELLER, shop ACTIVE | Xem shop đang quản lý |
| PATCH | /seller/shop | SELLER, shop ACTIVE | Sửa mô tả, địa chỉ, số điện thoại; đổi tên shop tối đa 30 ngày/lần. Gửi JSON, hoặc `multipart/form-data` khi kèm ảnh `logo`, `cover` (mỗi trường 1 ảnh, lưu Cloudinary thư mục `shops`) |
| POST | /seller/shop/bank/otp | SELLER, shop ACTIVE | Gửi mã OTP về email để đổi tài khoản ngân hàng |
| PATCH | /seller/shop/bank | SELLER, shop ACTIVE | Đổi tài khoản ngân hàng: cần mật khẩu + OTP, tối đa 30 ngày/lần, có email thông báo |

### Admin quản lý shop

| Phương thức | Đường dẫn | Quyền | Chức năng |
|---|---|---|---|
| GET | /admin/shops?status=&q=&page=&limit= | ADMIN | Danh sách shop: lọc trạng thái, tìm theo tên shop / email chủ shop, phân trang |
| GET | /admin/shops/:id | ADMIN | Hồ sơ đầy đủ (mã số thuế, ngân hàng, chủ shop) |
| PATCH | /admin/shops/:id/approve | ADMIN | Duyệt: shop ACTIVE, chủ shop thành SELLER (một transaction) |
| PATCH | /admin/shops/:id/reject | ADMIN | Từ chối, bắt buộc `reason` (5–500 ký tự) |
| PATCH | /admin/shops/:id/lock | ADMIN | Khóa shop đang hoạt động, bắt buộc `reason` |
| PATCH | /admin/shops/:id/unlock | ADMIN | Mở khóa |

Mỗi lần duyệt, từ chối, khóa, mở khóa đều gửi email cho chủ shop. Đổi trạng thái dùng cập nhật có điều kiện: hai admin thao tác cùng lúc thì chỉ một người thành công, người còn lại nhận 422.

### Sản phẩm (người bán)

| Phương thức | Đường dẫn | Quyền | Chức năng |
|---|---|---|---|
| POST | /seller/products | SELLER, shop ACTIVE | Tạo sản phẩm kèm ảnh và danh sách biến thể (form-data, một transaction) |
| GET | /seller/products?status=&q=&page=&limit= | SELLER, shop ACTIVE | Danh sách sản phẩm của shop mình |
| GET | /seller/products/:id | SELLER, shop ACTIVE | Chi tiết kèm biến thể (sản phẩm shop khác trả 404) |
| PATCH | /seller/products/:id | SELLER, shop ACTIVE | Sửa tên, loại mặt hàng, mô tả, thuộc tính; giữ / thêm ảnh (form-data) |
| PATCH | /seller/products/:id/status | SELLER, shop ACTIVE | Ẩn / hiện (`ACTIVE`, `HIDDEN`); sản phẩm bị cấm không tự đổi được |
| PATCH | /seller/products/:id/featured | SELLER, shop ACTIVE | Bật / tắt nổi bật, tối đa 10 sản phẩm mỗi shop |
| DELETE | /seller/products/:id | SELLER, shop ACTIVE | Xóa mềm (trạng thái `DELETED`) |
| POST | /seller/products/:id/skus | SELLER, shop ACTIVE | Thêm biến thể (size, màu, giá, tồn kho, ảnh riêng không bắt buộc; form-data) |
| PATCH | /seller/products/:id/skus/:skuId | SELLER, shop ACTIVE | Sửa mã, giá, tồn kho, ảnh, ngừng bán biến thể (không đổi size, màu; form-data) |

**Gửi dữ liệu dạng `multipart/form-data`** (tạo / sửa sản phẩm và biến thể):

| Trường | Kiểu | Ghi chú |
|---|---|---|
| `images` | File, 1–9 ảnh | Ảnh sản phẩm (JPEG / PNG / WebP, mỗi ảnh tối đa 5 MB); ảnh đầu là ảnh bìa |
| `product_name`, `id_category`, `description` | Text | Số gửi dạng chuỗi, server tự đổi |
| `attributes` | Text chứa JSON | `{"Chất liệu":"Cotton","Xuất xứ":"Việt Nam"}` |
| `skus` | Text chứa JSON | `[{"sku_code":"AT-DO-M","size":"M","color":"Đỏ","price":199000,"stock":10}]` |
| `keep_images` (chỉ khi sửa) | Text chứa JSON | Link các ảnh cũ muốn giữ, theo thứ tự; ảnh cuối cùng = ảnh giữ lại + ảnh mới gửi kèm |
| `image` (biến thể) | File, 1 ảnh | Ảnh riêng theo màu; khi sửa gửi `remove_image=true` để bỏ ảnh |

Server kiểm tra hết dữ liệu **rồi mới** tải ảnh lên Cloudinary (thư mục `fashion/shops/<id_shop>/products`); nếu lưu CSDL lỗi thì xóa luôn ảnh vừa tải, không để lại ảnh rác.

Quy tắc chính:
- Sản phẩm chỉ gắn vào **loại mặt hàng cấp cuối** (422 `CATEGORY_NOT_LEAF`).
- Mã SKU không trùng trong cùng shop; một sản phẩm không có hai biến thể cùng size và màu.
- Giá là số nguyên đồng, lớn hơn 0; tồn kho không âm (có ràng buộc CHECK trong CSDL).
- `min_price`, `max_price` của sản phẩm tự cập nhật theo các biến thể đang bán; `search_name` (không dấu, chữ thường) tự sinh từ tên để tìm kiếm.

### Admin kiểm duyệt sản phẩm

| Phương thức | Đường dẫn | Quyền | Chức năng |
|---|---|---|---|
| GET | /admin/products?status=&q=&shop=&page=&limit= | ADMIN | Danh sách sản phẩm, lọc theo trạng thái, shop, tìm theo tên |
| GET | /admin/products/:id | ADMIN | Chi tiết kèm biến thể, loại mặt hàng, shop |
| PATCH | /admin/products/:id/ban | ADMIN | Cấm sản phẩm vi phạm, bắt buộc `reason` |
| PATCH | /admin/products/:id/unban | ADMIN | Gỡ cấm: sản phẩm về `HIDDEN`, người bán kiểm tra rồi tự bật hiện |

Cấm và gỡ cấm đều gửi email cho chủ shop.

### Sản phẩm (công khai)

| Phương thức | Đường dẫn | Quyền | Chức năng |
|---|---|---|---|
| GET | /products?q=&category=&shop=&min_price=&max_price=&min_rating=&sort=&page=&limit= | Công khai | Tìm kiếm toàn sàn: tìm không dấu, lọc theo loại mặt hàng (gồm cả loại con), shop, khoảng giá, điểm đánh giá tối thiểu (`min_rating` 1–5); sắp xếp `newest` / `best_selling` / `price_asc` / `price_desc`. Mỗi sản phẩm có `rating_avg`, `rating_count` |
| GET | /products/:id | Công khai | Chi tiết sản phẩm: ảnh, thuộc tính, biến thể (kể cả biến thể ngừng bán, `is_active: false`), đường dẫn loại mặt hàng (`category.path`), thông tin shop (kèm logo), điểm đánh giá |
| GET | /products/:id/reviews?rating=&has_images=&page=&limit= | Công khai | Đánh giá đang hiện của sản phẩm (mới nhất trước), tên người đánh giá được che (`N***h`); kèm `summary`: điểm trung bình, số đánh giá, số đánh giá theo từng mức sao, số đánh giá có ảnh |
| GET | /shops/:slug/products?q=&category=&min_price=&max_price=&sort=&page=&limit= | Công khai | Tab "Tất cả sản phẩm" trên trang shop |
| GET | /shops/:slug/products/featured | Công khai | Sản phẩm nổi bật của shop (tối đa 10, theo `featured_order`) |

- Chỉ hiện sản phẩm `ACTIVE`, thuộc shop `ACTIVE` và còn ít nhất một biến thể đang bán. Sản phẩm ẩn, bị cấm, đã xóa hoặc của shop bị khóa trả 404 `PRODUCT_NOT_FOUND`.
- Không trả các trường nội bộ: `status`, `ban_reason`, `search_name`, `sku_code`.
- `page` mặc định 1, `limit` mặc định 20 (tối đa 50). `min_price` > `max_price` trả 400.

### Danh mục shop

Danh mục riêng của từng shop (ví dụ "Hàng mới về", "Sale"), dùng để chia tab trên trang shop. Khác với danh mục sàn: không ảnh hưởng hoa hồng và tìm kiếm toàn sàn.

| Phương thức | Đường dẫn | Quyền | Chức năng |
|---|---|---|---|
| GET | /seller/shop-categories | SELLER | Danh sách danh mục của shop, kèm số sản phẩm |
| POST | /seller/shop-categories | SELLER | Tạo danh mục `{ name, is_visible? }` (tối đa 20) |
| PATCH | /seller/shop-categories/reorder | SELLER | Sắp xếp `{ ids: [...] }`, gửi đủ id các danh mục theo thứ tự mới |
| PATCH | /seller/shop-categories/:id | SELLER | Đổi tên, ẩn / hiện |
| DELETE | /seller/shop-categories/:id | SELLER | Xóa danh mục; sản phẩm không bị xóa, chỉ bị gỡ khỏi danh mục |
| GET | /seller/shop-categories/:id/products | SELLER | Sản phẩm đang nằm trong danh mục |
| POST | /seller/shop-categories/:id/products | SELLER | Gắn sản phẩm `{ product_ids: [...] }` (bỏ qua sản phẩm đã gắn) |
| DELETE | /seller/shop-categories/:id/products | SELLER | Gỡ sản phẩm `{ product_ids: [...] }` |
| GET | /shops/:slug/categories | Công khai | Các tab danh mục đang hiện của shop, kèm số sản phẩm đang bán |
| GET | /shops/:slug/products?shop_category=:id | Công khai | Lọc sản phẩm của shop theo danh mục shop |

- Tên danh mục không trùng trong cùng shop, không phân biệt hoa thường: 409 `SHOP_CATEGORY_EXISTS`. Quá 20 danh mục: 422 `SHOP_CATEGORY_LIMIT`.
- Danh mục không thuộc shop mình, hoặc danh mục đang ẩn khi lọc công khai: 404 `SHOP_CATEGORY_NOT_FOUND`.
- Gắn sản phẩm không thuộc shop hoặc đã xóa: 404 `PRODUCT_NOT_FOUND`. `reorder` thiếu hoặc thừa id: 400 `INVALID_ORDER`.

### Giỏ hàng

Mỗi món trong giỏ là một biến thể (SKU). Giỏ không lưu giá: mỗi lần xem đều lấy giá hiện tại của SKU (giá chỉ được chốt khi đặt hàng). Thêm vào giỏ không giữ hàng: tồn kho chỉ bị trừ khi đặt hàng.

| Phương thức | Đường dẫn | Quyền | Chức năng |
|---|---|---|---|
| GET | /cart | CUSTOMER, SELLER | Xem giỏ, gom theo shop, kèm tạm tính từng shop, tổng số lượng và tổng tiền |
| POST | /cart/items | CUSTOMER, SELLER | Thêm `{ id_sku, quantity? }` (mặc định 1); biến thể đã có trong giỏ thì cộng dồn. 201: món mới, 200: cộng dồn |
| PATCH | /cart/items/:id | CUSTOMER, SELLER | Đổi số lượng `{ quantity }` và / hoặc đổi sang biến thể khác của cùng sản phẩm `{ id_sku }` |
| DELETE | /cart/items/:id | CUSTOMER, SELLER | Xóa một món |
| DELETE | /cart | CUSTOMER, SELLER | Xóa cả giỏ |

- `quantity` từ 1 đến 99, sai: 400. Số lượng sau khi cộng dồn hoặc gộp quá 99: 422 `QUANTITY_LIMIT`. Giỏ tối đa 100 biến thể khác nhau: 422 `CART_LIMIT`.
- SKU không tồn tại: 404 `SKU_NOT_FOUND`. SKU ngừng bán, sản phẩm không `ACTIVE` hoặc shop không `ACTIVE`: 422 `SKU_NOT_AVAILABLE`. Mua sản phẩm của shop mình: 422 `CANNOT_BUY_OWN_PRODUCT`. Vượt tồn kho: 422 `INSUFFICIENT_STOCK` (thông báo kèm số còn lại).
- Đổi biến thể sang sản phẩm khác: 422 `DIFFERENT_PRODUCT`. Nếu biến thể mới đã có trong giỏ thì gộp số lượng vào món đó và xóa món hiện tại (`id_cart_item` trả về là của món đã có).
- Món trong giỏ của người khác: 404 `CART_ITEM_NOT_FOUND`. ADMIN gọi /cart: 403.
- Món đã có trong giỏ nhưng sau đó không mua được vẫn hiện, kèm `available: false` và `unavailable_reason` (`SHOP_UNAVAILABLE`, `PRODUCT_UNAVAILABLE`, `SKU_INACTIVE`, `OUT_OF_STOCK`, `INSUFFICIENT_STOCK`), và không tính vào tạm tính, tổng tiền.

### Đặt hàng (người mua)

Mỗi lần đặt tạo **1 đơn tổng** (một lần thanh toán) và **mỗi shop 1 đơn con**. Giá, tên sản phẩm, hoa hồng (theo danh mục sàn) được chụp lại vào dòng hàng lúc đặt.

| Phương thức | Đường dẫn | Quyền | Chức năng |
|---|---|---|---|
| POST | /orders/preview | CUSTOMER, SELLER | Xem trước `{ cart_item_ids, voucher_codes? }`: gom theo shop, phí ship, tiền giảm, tổng tiền (không ghi gì) |
| POST | /orders | CUSTOMER, SELLER | Đặt hàng `{ cart_item_ids, voucher_codes?, receiver_name, receiver_phone, shipping_address, note?, payment_method }`, bắt buộc header `Idempotency-Key` |
| GET | /orders | CUSTOMER, SELLER | Đơn của tôi theo từng đơn con, lọc `status`, phân trang `page`, `limit` |
| GET | /orders/:id | CUSTOMER, SELLER | Chi tiết đơn tổng (id đơn tổng) |
| PATCH | /orders/sub-orders/:id/cancel | CUSTOMER, SELLER | Hủy đơn con `{ reason? }` |
| PATCH | /orders/sub-orders/:id/complete | CUSTOMER, SELLER | "Đã nhận hàng": đơn đã giao → hoàn tất (sai trạng thái: 422 `ORDER_NOT_COMPLETABLE`) |

- `payment_method`: `COD` → đơn con `PENDING` (chờ xác nhận). `VNPAY` → `PENDING_PAYMENT`, quá `ORDER_PAYMENT_TIMEOUT_MINUTES` phút chưa thanh toán thì tự hủy (`cancelled_by: SYSTEM`) và hoàn tồn kho.
- Đặt hàng chạy trong một transaction: kiểm tra lại từng món, xóa món khỏi giỏ, trừ tồn kho có điều kiện (`stock >= số lượng`, theo thứ tự `id_sku`), giữ lượt voucher có điều kiện, tạo đơn, ghi người đã dùng voucher. Lỗi ở bất kỳ bước nào thì không có gì thay đổi.
- `voucher_codes`: tối đa 1 mã sàn và 1 mã cho mỗi shop (xem mục **Voucher**). Đơn tổng có `discount_total` (giảm của shop + giảm của sàn) và `platform_voucher`; mỗi đơn con có `shop_discount`, `platform_discount`, `shop_voucher`. Số tiền của đơn con (`total`) = tiền hàng + ship − `shop_discount` − `platform_discount`.
- `Idempotency-Key`: chuỗi 8–100 ký tự (chữ, số, `-`, `_`), mỗi lần bấm "Đặt hàng" một key mới. Gửi lại cùng key, cùng nội dung: trả lại đúng đơn đã tạo (201, header `Idempotent-Replayed: true`). Lần trước chưa xong: 409 `REQUEST_IN_PROGRESS`. Cùng key, nội dung khác: 422 `IDEMPOTENCY_KEY_REUSED`. Thiếu key: 400 `IDEMPOTENCY_KEY_REQUIRED`.
- Món không có trong giỏ của mình: 404 `CART_ITEM_NOT_FOUND`. Hai yêu cầu cùng đặt một món trong giỏ: yêu cầu sau 409 `CART_CHANGED`. Không đủ hàng: 422 `INSUFFICIENT_STOCK`. Sản phẩm không còn bán: 422 `SKU_NOT_AVAILABLE`. Hàng của shop mình: 422 `CANNOT_BUY_OWN_PRODUCT`.
- Hủy: đơn đang chờ thanh toán thì hủy cả đơn tổng; đơn chờ xác nhận thì hủy riêng đơn con đó; trạng thái khác 422 `ORDER_NOT_CANCELLABLE`. Đơn của người khác: 404 `ORDER_NOT_FOUND`. Hủy đơn (người mua, người bán, hệ thống) đều trả lại lượt voucher.
- Người mua không thấy hoa hồng và số tiền người bán nhận.

### Đơn hàng (người bán)

| Phương thức | Đường dẫn | Quyền | Chức năng |
|---|---|---|---|
| GET | /seller/orders | SELLER | Đơn con của shop, lọc `status`, tìm `q` theo mã đơn, phân trang. Chờ xác nhận: cũ nhất trước |
| GET | /seller/orders/:id | SELLER | Chi tiết đơn con: dòng hàng, người nhận, hoa hồng, tiền thực nhận, trạng thái tiền `money_status` (`NOT_YET` chưa giao, `PENDING` tạm giữ, `AVAILABLE` đã vào khả dụng, `NONE` hủy / hoàn hàng) |
| PATCH | /seller/orders/:id/confirm | SELLER | Chờ xác nhận → đã xác nhận |
| PATCH | /seller/orders/:id/ship | SELLER | Đã xác nhận → đang giao: giao cho đơn vị vận chuyển, sinh mã vận đơn `tracking_code` (sai trạng thái: 422 `ORDER_NOT_SHIPPABLE`) |
| PATCH | /seller/orders/:id/cancel | SELLER | Hủy `{ reason }` (5–500 ký tự) khi chờ xác nhận hoặc đã xác nhận, hoàn tồn kho |

- Người bán không thấy đơn đang chờ thanh toán. Đơn của shop khác: 404. Sai trạng thái: 422 `ORDER_NOT_CONFIRMABLE` / `ORDER_NOT_CANCELLABLE`. Người mua vừa hủy cùng lúc: 409 `ORDER_STATUS_CHANGED`.

### Admin xem đơn hàng

| Phương thức | Đường dẫn | Quyền | Chức năng |
|---|---|---|---|
| GET | /admin/orders | ADMIN | Đơn con toàn sàn, lọc `status`, tìm `q` theo mã đơn hoặc email người mua, phân trang |
| GET | /admin/orders/:id | ADMIN | Chi tiết đơn tổng: người mua, các đơn con, hoa hồng từng dòng |
| PATCH | /admin/orders/sub-orders/:id/refund/approve | ADMIN | Duyệt yêu cầu hoàn tiền của người mua (`REQUESTED`) và gọi ngay API hoàn tiền VNPay |
| PATCH | /admin/orders/sub-orders/:id/refund/reject | ADMIN | Từ chối yêu cầu hoàn tiền `{ reason }` (5–500 ký tự) |
| PATCH | /admin/orders/sub-orders/:id/refund/retry | ADMIN | Gọi lại VNPay cho đơn hoàn tiền thất bại (`FAILED`) |

- Lọc theo hoàn tiền: `GET /admin/orders?refund_status=REQUESTED` (chờ duyệt), `FAILED` (cần thử lại)... Chi tiết đơn có nhật ký các lần gọi API hoàn tiền (`refunds`) và các lần thanh toán (`payments`).

### Thanh toán VNPay

Mỗi lần người mua bấm "Thanh toán" tạo một bản ghi trong bảng `payments` (một đơn thử tối đa 10 lần). **Chỉ IPN** (máy chủ VNPay gọi, có chữ ký HMAC-SHA512) mới cập nhật đơn; Return URL đi qua trình duyệt nên chỉ dùng để hiển thị.

| Phương thức | Đường dẫn | Quyền | Chức năng |
|---|---|---|---|
| POST | /orders/:id/payments/vnpay | CUSTOMER, SELLER | Tạo link thanh toán cho đơn VNPAY còn hạn, chưa trả. Trả `payment_url`, `txn_ref` (mã đơn + `P` + lần thử), `amount` (tính ở server) |
| GET | /payments/vnpay/ipn | VNPay (không token) | VNPay báo kết quả. Trả `{ RspCode, Message }`: `97` sai chữ ký, `01` không có giao dịch, `04` sai số tiền, `02` đã xử lý rồi, `00` đã ghi nhận, `99` lỗi khác |
| GET | /payments/vnpay/return | Trình duyệt (không token) | Kiểm chữ ký, trả kết quả để hiển thị. Sai chữ ký: 400 `INVALID_SIGNATURE` |

- Tạo link: đơn COD → 422 `PAYMENT_METHOD_MISMATCH`; đã trả → 422 `ORDER_ALREADY_PAID`; hết hạn hoặc đã hủy → 422 `ORDER_PAYMENT_EXPIRED`; quá 10 lần → 422 `PAYMENT_ATTEMPTS_EXCEEDED`; chưa cấu hình VNPay → 503 `PAYMENT_NOT_CONFIGURED`. Hạn của link (`vnp_ExpireDate`) bằng hạn thanh toán của đơn.
- IPN thành công (`vnp_ResponseCode = 00` và `vnp_TransactionStatus = 00`), trong một transaction: payment → `SUCCESS` (lưu nguyên dữ liệu IPN ở `raw_ipn`), đơn tổng `UNPAID` → `PAID`, đơn con `PENDING_PAYMENT` → `PENDING` (người bán bắt đầu thấy đơn). Thất bại: payment → `FAILED`, đơn vẫn chờ, còn hạn thì tạo link mới.
- VNPay gọi IPN nhiều lần: lần sau trả `02`, không xử lý lại (cập nhật có điều kiện).
- Thử IPN ở máy cá nhân: VNPay không gọi được vào `localhost`. Dùng bộ Postman (tự ký IPN bằng `VNP_HASH_SECRET` để ở biến secret của môi trường Postman) hoặc mở đường hầm (vd `cloudflared tunnel --url http://localhost:3000`) rồi khai URL IPN công khai trong trang quản trị sandbox VNPay.

### Hoàn tiền (API refund của VNPay)

Áp dụng cho đơn con **đã thanh toán** mà bị hủy hoặc giao thất bại. Số tiền hoàn = số người mua đã trả cho đơn con đó (`02` hoàn toàn phần nếu bằng cả giao dịch, `03` hoàn một phần).

| Ai hủy | `refund_status` | Diễn biến |
|---|---|---|
| Người mua (đơn chờ xác nhận) | `REQUESTED` | Bắt buộc lý do (thiếu: 400 `REFUND_REASON_REQUIRED`). Admin xét lý do: duyệt → gọi VNPay; từ chối → `REJECTED`, ghi `refund_reject_reason` |
| Người bán | `APPROVED` → gọi VNPay ngay | Không cần admin duyệt |
| Hệ thống (tiền về sau khi đơn đã tự hủy) | `APPROVED` → gọi VNPay ngay | Không cần admin duyệt |
| Giao thất bại (đơn vị vận chuyển báo) | `APPROVED` → gọi VNPay ngay | Hoàn cả tiền hàng và phí ship, không cần admin duyệt |

- Gọi VNPay: `PROCESSING` → `REFUNDED` (VNPay trả `00`, chữ ký phản hồi đúng) hoặc `FAILED` (VNPay từ chối, sai chữ ký phản hồi, lỗi mạng); admin thử lại. Mỗi lần gọi ghi một dòng vào bảng `refunds` (mã yêu cầu, số tiền, mã phản hồi, người thực hiện).
- Chuyển sang `PROCESSING` bằng cập nhật có điều kiện: nhiều admin bấm cùng lúc chỉ gọi VNPay một lần.
- Mọi đơn con đều đã hủy / giao thất bại và đã hoàn → `payment_status` của đơn tổng thành `REFUNDED`.
- Lưu ý: VNPay **hạn chế chức năng hoàn tiền trên sandbox**; cần liên hệ VNPay mở quyền, nếu chưa mở thì yêu cầu hoàn tiền sẽ ở `FAILED` kèm mã lỗi VNPay trả về.

### Voucher

Hai loại: **voucher shop** (người bán tạo, chỉ giảm tiền hàng của shop đó, người bán chịu) và **voucher sàn** (admin tạo, giảm trên cả đơn tổng, sàn chịu). Không giảm phí ship.

| Phương thức | Đường dẫn | Quyền | Chức năng |
|---|---|---|---|
| GET | /seller/vouchers | SELLER | Voucher của shop mình, lọc `status` (`upcoming` / `ongoing` / `ended`), tìm `q` theo mã hoặc tên, phân trang |
| POST | /seller/vouchers | SELLER | Tạo voucher shop |
| GET | /seller/vouchers/:id | SELLER | Chi tiết, kèm `state`, `used_count`, `remaining` |
| PATCH | /seller/vouchers/:id | SELLER | Sửa (xem quy tắc bên dưới) |
| PATCH | /seller/vouchers/:id/end | SELLER | Kết thúc sớm voucher đang diễn ra |
| DELETE | /seller/vouchers/:id | SELLER | Xóa voucher chưa bắt đầu |
| GET, POST, PATCH, DELETE | /admin/vouchers... | ADMIN | Như trên, cho voucher sàn |
| GET | /vouchers | Công khai | Voucher sàn đang diễn ra, còn lượt |
| GET | /shops/:slug/vouchers | Công khai | Voucher của shop đang diễn ra, còn lượt |

- Tạo: `{ code, name, discount_type, discount_value, max_discount?, min_order_value?, usage_limit, start_at, end_at }`.
  - `code`: 5–20 chữ cái không dấu hoặc chữ số, tự đổi in hoa, **duy nhất toàn sàn** (trùng: 409 `VOUCHER_CODE_EXISTS`).
  - `discount_type`: `FIXED` (giảm số tiền, tối thiểu 1.000đ) hoặc `PERCENT` (1–100%, **bắt buộc** `max_discount`).
  - `min_order_value`: tiền hàng tối thiểu (mặc định 0). `usage_limit`: tổng số lượt. Mỗi người dùng một voucher **1 lần**.
  - `start_at`, `end_at`: ISO 8601 có múi giờ (vd `2026-12-10T00:00:00+07:00`), bắt đầu không ở quá khứ, chạy tối đa 180 ngày.
- Sửa: chưa bắt đầu thì sửa được mọi trường; đang diễn ra chỉ đổi tên, tăng `usage_limit`, lùi `end_at` (trường khác: 422 `VOUCHER_FIELD_LOCKED`); đã kết thúc: 422 `VOUCHER_ENDED`. Kết thúc sớm voucher chưa bắt đầu: 422 `VOUCHER_NOT_ONGOING`. Xóa voucher đã bắt đầu: 422 `VOUCHER_NOT_DELETABLE`. Voucher vừa đổi trạng thái giữa chừng: 409 `VOUCHER_STATUS_CHANGED`.
- Voucher của shop khác, hoặc voucher shop gọi qua `/admin`: 404 `VOUCHER_NOT_FOUND`.

**Tính tiền khi đặt hàng**
- Voucher shop: tính trên tiền hàng của shop đó. Hoa hồng sàn vẫn tính trên giá trước giảm, nên tiền giảm không vượt phần người bán nhận (`seller_amount` ≥ 0).
- Voucher sàn: tính trên tổng tiền hàng sau khi trừ voucher shop, rồi **chia về các đơn con theo tỉ lệ tiền hàng** (làm tròn đến đồng, đồng lẻ cho đơn có phần lẻ lớn nhất). Người bán vẫn nhận đủ. Hủy / hoàn tiền một đơn con thì hoàn đúng số người mua đã trả cho đơn con đó.
- Lỗi: 404 `VOUCHER_NOT_FOUND`; 422 `VOUCHER_NOT_STARTED`, `VOUCHER_EXPIRED`, `VOUCHER_USED_UP`, `VOUCHER_ALREADY_USED`, `VOUCHER_MIN_ORDER_NOT_MET`, `VOUCHER_NOT_APPLICABLE` (không có hàng của shop đó trong đơn), `DUPLICATE_VOUCHER` (2 mã sàn hoặc 2 mã cùng shop).

**Chống dùng quá lượt** (trong transaction đặt hàng)
- `UPDATE vouchers SET used_count = used_count + 1 WHERE ... AND used_count < usage_limit AND <đang trong thời gian>`: nhiều người cùng dùng voucher còn 1 lượt thì chỉ một người được.
- Bảng `voucher_usages` unique `(id_voucher, id_user)`: một người mở 2 tab đặt cùng mã thì tab sau 422 `VOUCHER_ALREADY_USED`, không tạo đơn, không mất lượt.
- CHECK trong CSDL: `0 ≤ used_count ≤ usage_limit`.

**Hủy đơn trả lại lượt**: voucher shop trả khi đơn con dùng nó bị hủy; voucher sàn trả khi mọi đơn con của đơn tổng đều đã hủy. Khi hủy, dòng đơn tổng được khóa trước nên hai đơn con bị hủy cùng lúc vẫn trả voucher sàn đúng một lần.

### Giao hàng (đơn vị vận chuyển giả lập)

Trạng thái đơn con: `CONFIRMED → SHIPPING → DELIVERED → COMPLETED`, hoặc `SHIPPING → RETURNED` (giao thất bại).

| Phương thức | Đường dẫn | Quyền | Chức năng |
|---|---|---|---|
| PATCH | /seller/orders/:id/ship | SELLER | Giao cho đơn vị vận chuyển, sinh mã vận đơn (`VD` + 10 ký tự) |
| POST | /shipping/webhook | Đơn vị vận chuyển (không token) | Báo kết quả `{ tracking_code, status: DELIVERED \| FAILED, reason?, timestamp }`, header `X-Signature` |
| PATCH | /orders/sub-orders/:id/complete | CUSTOMER, SELLER | Người mua bấm "Đã nhận hàng" |

- **Chữ ký webhook:** `X-Signature` = HMAC-SHA256 (khóa `SHIPPING_WEBHOOK_SECRET`) của chuỗi `tracking_code|status|reason|timestamp` (không có lý do thì để trống), dạng hex. Sai chữ ký: 401 `INVALID_SIGNATURE`. `timestamp` (mili giây) lệch quá 5 phút: 400 `WEBHOOK_EXPIRED` (chống gửi lại tin cũ). Mã vận đơn không có: 404 `SHIPMENT_NOT_FOUND`. Chưa cấu hình: 503 `SHIPPING_NOT_CONFIGURED`.
- Webhook trả `{ data: { applied, status } }`. `applied: false`: tin trùng hoặc đơn không còn đang giao (đơn vị vận chuyển gửi lại nhiều lần chỉ xử lý một lần).
- **Giao thành công** (`DELIVERED`): ghi `delivered_at`, cộng `sold_count` của sản phẩm, cộng tiền tạm giữ cho người bán (xem mục **Ví người bán**), hẹn giờ tự hoàn tất sau `AUTO_COMPLETE_DAYS` ngày (BullMQ; server khởi động sẽ quét đơn quá thời gian chờ).
- **Giao thất bại** (`FAILED`, bắt buộc `reason`): `RETURNED`, ghi `return_reason`, `returned_at`; hoàn tồn kho, trả lượt voucher; đơn đã trả VNPay thì tự hoàn tiền (cả tiền hàng và phí ship). Không cộng lượt bán.
- **Hoàn tất** (`COMPLETED`): người mua bấm "Đã nhận hàng", hoặc hệ thống tự hoàn tất; tiền của đơn chuyển từ tạm giữ sang khả dụng. Hai việc xảy ra cùng lúc thì chỉ một bên thành công (bên kia 409 `ORDER_STATUS_CHANGED`).
- Thử ở máy cá nhân: dùng bộ Postman `shipping-tests` (tự ký webhook bằng biến secret `shippingWebhookSecret` của môi trường Postman, giá trị bằng `SHIPPING_WEBHOOK_SECRET`).

### Ví người bán và rút tiền

Mỗi shop có hai quỹ: **tạm giữ** (`pending_balance`, chưa rút được) và **khả dụng** (`available_balance`, rút được). Mọi thay đổi số dư là một **bút toán** trong bảng `ledger_entries` (sổ cái), kèm số dư sau bút toán; số dư luôn bằng tổng các bút toán.

| Sự kiện | Bút toán |
|---|---|
| Giao thành công (COD và VNPay như nhau) | `ORDER_DELIVERED`: tạm giữ + tiền người bán nhận (`seller_amount`) |
| Hoàn tất (người mua bấm "Đã nhận hàng" hoặc sau `AUTO_COMPLETE_DAYS` ngày) | `ORDER_COMPLETED`: tạm giữ −, khả dụng + |
| Gửi lệnh rút | `WITHDRAWAL`: khả dụng − số tiền rút; `WITHDRAWAL_FEE`: khả dụng − phí (nếu có) |
| Admin từ chối / người bán hủy lệnh rút | `WITHDRAWAL_REVERSAL`, `FEE_REVERSAL`: trả lại khả dụng |

Hủy đơn hoặc giao thất bại: chưa có bút toán nào (tiền chỉ ghi khi giao thành công), không cần đảo.

| Phương thức | Đường dẫn | Quyền | Chức năng |
|---|---|---|---|
| GET | /seller/wallet | SELLER | Số dư tạm giữ, khả dụng; đã rút hôm nay, còn được rút, phí lần tới, khóa rút đến lúc nào; tài khoản ngân hàng (che số) |
| GET | /seller/wallet/transactions | SELLER | Lịch sử bút toán, mới nhất trước, lọc `bucket`, `type`, phân trang |
| POST | /seller/withdrawals | SELLER | Gửi lệnh rút `{ amount }`, bắt buộc header `Idempotency-Key` |
| GET | /seller/withdrawals | SELLER | Danh sách lệnh rút, lọc `status` |
| GET | /seller/withdrawals/:id | SELLER | Chi tiết lệnh rút |
| PATCH | /seller/withdrawals/:id/cancel | SELLER | Hủy lệnh đang chờ, trả lại tiền và phí |
| GET | /admin/withdrawals | ADMIN | Lệnh rút toàn sàn, lọc `status` (chờ chuyển khoản: cũ nhất trước), tìm `q` theo tên shop |
| GET | /admin/withdrawals/:id | ADMIN | Chi tiết, số tài khoản đầy đủ, các bút toán |
| PATCH | /admin/withdrawals/:id/paid | ADMIN | Đã chuyển khoản (ngoài hệ thống) `{ transfer_ref }` |
| PATCH | /admin/withdrawals/:id/reject | ADMIN | Từ chối `{ reason }` (5–500 ký tự), trả lại tiền và phí |

- **Quy tắc rút:** tối thiểu `WITHDRAWAL_MIN_AMOUNT` (sai: 400). Lần rút đầu mỗi tháng miễn phí, từ lần thứ 2 thu `WITHDRAWAL_FEE` (lệnh bị từ chối / hủy không tính). Tổng tiền rút trong ngày (giờ Việt Nam) không quá `WITHDRAWAL_DAILY_LIMIT`. Tiền rút và phí bị trừ khỏi khả dụng ngay khi gửi lệnh (giữ chỗ); số tài khoản ngân hàng được chụp vào lệnh.
- **Lỗi:** chưa có tài khoản ngân hàng: 422 `BANK_ACCOUNT_MISSING`; vừa đổi tài khoản trong 24 giờ: 422 `BANK_RECENTLY_CHANGED`; không đủ khả dụng (tiền rút + phí): 422 `INSUFFICIENT_BALANCE`; vượt hạn mức ngày: 422 `DAILY_LIMIT_EXCEEDED`; lệnh không còn chờ: 422 `WITHDRAWAL_NOT_PENDING`; vừa được xử lý ở nơi khác: 409 `WITHDRAWAL_STATUS_CHANGED`.
- **Đổi tài khoản ngân hàng** khi đang có lệnh rút chờ chuyển khoản: 422 `WITHDRAWAL_PENDING`. Sau khi đổi, rút tiền bị khóa 24 giờ.
- **Chống vượt hạn mức khi gửi nhiều lệnh cùng lúc:** lệnh rút khóa dòng shop trước (câu `UPDATE`), nên các lệnh của cùng một shop chạy lần lượt và phép cộng số đã rút trong ngày luôn đúng. CHECK trong CSDL: số dư không âm, bút toán khác 0, mỗi đơn con chỉ ghi mỗi loại bút toán một lần (unique).
- Admin đánh dấu đã chuyển / từ chối: gửi email cho chủ shop.

### Đánh giá sản phẩm

| Phương thức | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| POST | /reviews | CUSTOMER, SELLER | Viết đánh giá, `multipart/form-data`: `id_sub_order_item`, `rating` (1–5), `comment` (tối đa 1000 ký tự, không bắt buộc), `images` (tối đa 5 ảnh, Cloudinary thư mục `reviews`) |
| GET | /reviews/pending | CUSTOMER, SELLER | Sản phẩm chờ đánh giá: dòng hàng thuộc đơn con đã hoàn tất, chưa đánh giá (mới hoàn tất trước) |
| GET | /reviews/me | CUSTOMER, SELLER | Đánh giá của tôi, kể cả đánh giá bị ẩn (kèm lý do) |
| GET | /admin/reviews?status=&rating=&q= | ADMIN | Mọi đánh giá, lọc trạng thái, số sao, tên sản phẩm |
| PATCH | /admin/reviews/:id/hide | ADMIN | Ẩn đánh giá vi phạm `{ reason }` (5–500 ký tự) |
| PATCH | /admin/reviews/:id/unhide | ADMIN | Hiện lại đánh giá đã ẩn |

- **Điều kiện:** chỉ đánh giá được dòng hàng trong đơn của chính mình (không thì 404 `ORDER_ITEM_NOT_FOUND`) và đơn con đã hoàn tất (422 `ORDER_NOT_COMPLETED`). Mỗi dòng hàng một lần (409 `REVIEW_EXISTS`, unique `id_sub_order_item`). Không giới hạn thời gian. Kích cỡ, màu đã mua được chụp vào đánh giá.
- **Điểm sản phẩm:** `products.rating_avg`, `rating_count` chỉ tính đánh giá đang hiện, được tính lại trong cùng transaction khi thêm / ẩn / hiện đánh giá. Dòng sản phẩm được khóa trước (`SELECT ... FOR UPDATE`) nên nhiều đánh giá cùng lúc vẫn ra điểm đúng.
- **Admin ẩn / hiện:** cập nhật có điều kiện theo trạng thái cũ, hai admin bấm cùng lúc thì một người nhận 422 (`REVIEW_NOT_VISIBLE` / `REVIEW_NOT_HIDDEN`).
- **CHECK trong CSDL:** số sao 1–5, tối đa 5 ảnh, ẩn thì phải có lý do; điểm trung bình 0–5, số đánh giá không âm.
