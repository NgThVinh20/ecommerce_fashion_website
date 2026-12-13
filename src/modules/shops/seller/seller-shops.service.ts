// Người bán: đăng ký mở shop, sửa hồ sơ chờ duyệt, quản lý shop (đổi tên 30 ngày), đổi tài khoản ngân hàng kèm OTP.
import bcrypt from 'bcrypt';
import type { Prisma, Shop } from '@prisma/client';
import { prisma } from '../../../lib/prisma';
import { deleteImages, uploadImages } from '../../../lib/cloudinary';
import { slugify } from '../../../lib/slug';
import { sendMail } from '../../../lib/mailer';
import { consumeOtp, issueOtp } from '../../../lib/otp';
import { deletePrivate } from '../../../lib/private-storage';
import { AppError } from '../../../middlewares/errorHandler';
import * as identity from '../shop-identity.service';
import type { RegisterShopInput, UpdateApplicationInput, UpdateBankInput, UpdatePickupInput, UpdateShopInput } from './seller-shops.schema';

const BANK_UPDATE_INTERVAL_DAYS = 30; 
const SHOP_RENAME_INTERVAL_DAYS = 30; 


function countUpdate(last: Date | null, days: number, code: string, action: string) {
  if (!last) return;
  const next = new Date(last.getTime() + days * 86400_000);
  if (next > new Date()) {
    const nextText = next.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
    throw new AppError(422, code, `Mỗi ${days} ngày chỉ được ${action} một lần. Lần tiếp theo từ ${nextText}`);
  }
}

// tạo slug duy nhất từ tên shop, nếu trùng thì thêm "-2", "-3", ...
async function generateUniqueSlug(name: string) {
  const base = slugify(name) || 'shop';
  let slug = base;
  let i = 2;
  while (await prisma.shop.findUnique({ where: { slug } })) {
    slug = `${base}-${i++}`;
  }
  return slug;
}

// Trả hồ sơ shop kèm tóm tắt CCCD (chỉ số đã che). Số đầy đủ và ảnh chỉ admin xem được.
const withIdentity = async (shop: Shop) => ({ ...shop, identity: await identity.getSummary(shop.id_shop) });

export async function register(
  id_user: number,
  input: RegisterShopInput,
  images: { front: Express.Multer.File; back: Express.Multer.File },
) {
  const existed = await prisma.shop.findUnique({ where: { id_user } });
  if (existed) throw new AppError(409, 'SHOP_EXISTS', 'Tài khoản đã đăng ký gian hàng');

  const { cccd_number, ...shopData } = input;
  const slug = await generateUniqueSlug(input.shop_name);

  // Mã hóa và lưu ảnh trước; lưu CSDL lỗi (vd trùng tên shop) thì xóa ảnh vừa lưu
  const stored = await identity.storeBothImages(images.front, images.back);
  try {
    const shop = await prisma.shop.create({
      data: {
        ...shopData, id_user, slug,
        identity: {
          create: {
            ...identity.encryptNumber(cccd_number),
            front_public_id: stored.front.public_id, front_mime: stored.front.mime,
            back_public_id: stored.back.public_id, back_mime: stored.back.mime,
          },
        },
      },
    });
    return withIdentity(shop);
  } catch (err) {
    await deletePrivate([stored.front.public_id, stored.back.public_id]);
    throw err;
  }
}

export async function getInfo(id_user: number) {
  const shop = await prisma.shop.findUnique({ where: { id_user } });
  if (!shop) throw new AppError(404, 'SHOP_NOT_FOUND', 'Bạn chưa đăng ký gian hàng');
  return withIdentity(shop);
}

export async function update(
  shop: Shop,
  input: UpdateShopInput,
  images: { logo?: Express.Multer.File; cover?: Express.Multer.File } = {},
) {
  const { shop_name, ...rest } = input;
  const data: Prisma.ShopUpdateInput = rest;

  // bỏ qua tên cũ 
  if (shop_name && shop_name !== shop.shop_name) {
    countUpdate(shop.name_updated_at, SHOP_RENAME_INTERVAL_DAYS, 'SHOP_RENAME_TOO_SOON', 'đổi tên shop');
    const existName = await prisma.shop.findUnique({ where: { shop_name } });
    if (existName) throw new AppError(409, 'SHOP_NAME_EXISTS', 'Tên shop đã được sử dụng');
    data.shop_name = shop_name;
    data.name_updated_at = new Date(); // slug giữ nguyên để link cũ của shop không bị hỏng
  }

  // Kiểm tra xong mới tải ảnh; lưu lỗi thì xóa ảnh vừa tải.
  // Ảnh cũ chưa xóa trên Cloudinary (cùng việc tồn đọng "dọn ảnh Cloudinary" của sản phẩm).
  const files = [images.logo, images.cover].filter((f): f is Express.Multer.File => !!f);
  const uploaded = files.length > 0 ? await uploadImages(files, 'shops') : [];
  let i = 0;
  if (images.logo) data.logo_url = uploaded[i++].url;
  if (images.cover) data.cover_url = uploaded[i++].url;
  try {
    return await prisma.shop.update({ where: { id_shop: shop.id_shop }, data });
  } catch (err) {
    await deleteImages(uploaded.map((u) => u.public_id));
    throw err;
  }
}

// PATCH /seller/shop/pickup: địa chỉ lấy hàng, áp dụng cho các đơn đặt từ lúc này (đơn cũ giữ địa chỉ đã chụp)
export async function updatePickup(shop: Shop, input: UpdatePickupInput) {
  return prisma.shop.update({
    where: { id_shop: shop.id_shop },
    data: { ...input, pickup_note: input.pickup_note || null },
  });
}

// Sửa hồ sơ đăng ký (PATCH /shops/info) khi shop chưa được duyệt:
// - PENDING: chỉ sửa thông tin, vẫn chờ duyệt
// - REJECTED: sửa xong tự chuyển về PENDING để admin duyệt lại (gửi lại hồ sơ)
// Shop chưa từng hoạt động nên không áp dụng quy tắc 30 ngày; slug giữ nguyên.
export async function updateApplication(
  id_user: number,
  input: UpdateApplicationInput,
  images: { front?: Express.Multer.File; back?: Express.Multer.File } = {},
) {
  const shop = await prisma.shop.findUnique({ where: { id_user } });
  if (!shop) throw new AppError(404, 'SHOP_NOT_FOUND', 'Bạn chưa đăng ký gian hàng');
  if (shop.status !== 'PENDING' && shop.status !== 'REJECTED') {
    throw new AppError(
      422,
      'SHOP_NOT_EDITABLE',
      'Gian hàng đã được duyệt, vui lòng sửa thông tin trong trang quản lý gian hàng',
    );
  }

  if (input.shop_name && input.shop_name !== shop.shop_name) {
    const existName = await prisma.shop.findUnique({ where: { shop_name: input.shop_name } });
    if (existName) throw new AppError(409, 'SHOP_NAME_EXISTS', 'Tên shop đã được sử dụng');
  }

  const { cccd_number, ...shopInput } = input;
  const data: Prisma.ShopUpdateManyMutationInput = { ...shopInput };
  if (shop.status === 'REJECTED') {
    data.status = 'PENDING';  // gửi lại hồ sơ
    data.reject_reason = null;
  }

  // CCCD: có thay đổi (số mới và / hoặc ảnh mới) thì mã hóa. Chưa từng có CCCD thì phải gửi đủ số + hai ảnh.
  const oldIdentity = await prisma.shopIdentity.findUnique({ where: { id_shop: shop.id_shop } });
  const changesIdentity = !!(cccd_number || images.front || images.back);
  if (changesIdentity && !oldIdentity && !(cccd_number && images.front && images.back)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Lần đầu cung cấp CCCD cần gửi đủ số CCCD và ảnh hai mặt');
  }
  const newFiles: string[] = [];
  const identityData: Prisma.ShopIdentityUpdateInput = {};
  if (cccd_number) Object.assign(identityData, identity.encryptNumber(cccd_number));
  try {
    if (images.front) {
      const f = await identity.storeImage(images.front, 'front');
      newFiles.push(f.public_id);
      identityData.front_public_id = f.public_id;
      identityData.front_mime = f.mime;
    }
    if (images.back) {
      const b = await identity.storeImage(images.back, 'back');
      newFiles.push(b.public_id);
      identityData.back_public_id = b.public_id;
      identityData.back_mime = b.mime;
    }

    // Cập nhật có điều kiện: chỉ đổi khi trạng thái chưa thay đổi kể từ lúc đọc
    // (ví dụ admin vừa duyệt / từ chối đúng lúc người bán đang sửa). Lỗi ở bước nào thì hủy cả hồ sơ lẫn CCCD.
    await prisma.$transaction(async (tx) => {
      const result = await tx.shop.updateMany({ where: { id_shop: shop.id_shop, status: shop.status }, data });
      if (result.count === 0) {
        throw new AppError(409, 'SHOP_STATUS_CHANGED', 'Trạng thái gian hàng vừa thay đổi, vui lòng tải lại và thử lại');
      }
      if (changesIdentity) {
        if (oldIdentity) {
          await tx.shopIdentity.update({ where: { id_shop: shop.id_shop }, data: identityData });
        } else {
          await tx.shopIdentity.create({
            data: {
              id_shop: shop.id_shop,
              cccd_number_enc: identityData.cccd_number_enc as string,
              cccd_last4: identityData.cccd_last4 as string,
              front_public_id: identityData.front_public_id as string,
              front_mime: identityData.front_mime as string,
              back_public_id: identityData.back_public_id as string,
              back_mime: identityData.back_mime as string,
            },
          });
        }
      }
    });
  } catch (err) {
    await deletePrivate(newFiles);
    throw err;
  }

  // Đã lưu xong: xóa ảnh CCCD cũ bị thay
  if (oldIdentity) {
    const replaced: string[] = [];
    if (images.front) replaced.push(oldIdentity.front_public_id);
    if (images.back) replaced.push(oldIdentity.back_public_id);
    await deletePrivate(replaced);
  }
  return withIdentity(await prisma.shop.findUniqueOrThrow({ where: { id_shop: shop.id_shop } }));
}

// Đổi tài khoản ngân hàng 

// ẩn số tài khoản ngân hàng
const maskAccount = (n: string) => '*'.repeat(Math.max(n.length - 4, 0)) + n.slice(-4);

// tối đa 1 lần đổi mỗi 30 ngày (lần khai lúc đăng ký shop không tính); đang có lệnh rút chờ chuyển khoản thì không cho đổi
async function verifyUpdateBank(shop: Shop, db: Prisma.TransactionClient = prisma) {
  countUpdate(shop.bank_updated_at, BANK_UPDATE_INTERVAL_DAYS, 'BANK_UPDATE_TOO_SOON', 'đổi tài khoản ngân hàng');
  const pending = await db.withdrawal.count({ where: { id_shop: shop.id_shop, status: 'PENDING' } });
  if (pending > 0) {
    throw new AppError(422, 'WITHDRAWAL_PENDING', 'Đang có lệnh rút tiền chờ chuyển khoản, chưa đổi được tài khoản ngân hàng');
  }
}

async function findOwner(id_user: number) {
  const user = await prisma.user.findUnique({
    where: { id_user },
    select: { email: true, fullname: true, hash_password: true },
  });
  if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'Không tìm thấy người dùng');
  return user;
}

// gửi mã OTP về email chủ shop trước khi đổi
export async function sendBankOtp(shop: Shop, id_user: number) {
  await verifyUpdateBank(shop);
  const user = await findOwner(id_user);

  const result = await issueOtp('bank', id_user, (otp) =>
    sendMail({
      to: user.email,
      subject: 'Mã xác nhận đổi tài khoản ngân hàng',
      text: `Mã xác nhận đổi tài khoản ngân hàng của shop ${shop.shop_name} là ${otp}. Mã có hiệu lực trong 5 phút.`,
      html: `<p>Xin chào ${user.fullname},</p>
             <p>Mã xác nhận đổi tài khoản ngân hàng nhận tiền của shop <b>${shop.shop_name}</b> là:
             <b style="font-size:20px;letter-spacing:4px">${otp}</b></p>
             <p>Mã có hiệu lực trong 5 phút. Nếu bạn không yêu cầu đổi tài khoản, hãy đổi mật khẩu ngay.</p>`,
    }),
  );
  if (!result.sent) {
    throw new AppError(429, 'OTP_TOO_FREQUENT', `Vui lòng đợi ${result.retry_after} giây trước khi gửi lại mã`);
  }
  const { sent, ...info } = result;
  return { message: 'Đã gửi mã xác nhận tới email', ...info };
}

export async function updateBank(shop: Shop, id_user: number, input: UpdateBankInput) {
  await verifyUpdateBank(shop);
  const user = await findOwner(id_user);

  // nhập lại mật khẩu
  if (!(await bcrypt.compare(input.password, user.hash_password))) {
    throw new AppError(422, 'INVALID_PASSWORD', 'Mật khẩu không đúng');
  }

  //  mã OTP đúng 
  await consumeOtp('bank', id_user, input.otp);

  // Cập nhật trước (khóa dòng shop), rồi kiểm tra lại lệnh rút chờ: người bán gửi lệnh rút đúng lúc này thì một bên chờ bên kia.
  // Sau khi đổi, rút tiền bị khóa 24 giờ (kiểm tra ở lệnh rút, theo bank_updated_at).
  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.shop.update({
      where: { id_shop: shop.id_shop },
      data: {
        bank_name: input.bank_name,
        bank_account_number: input.bank_account_number,
        bank_account_name: input.bank_account_name,
        bank_updated_at: new Date(),
      },
    });
    await verifyUpdateBank(shop, tx);
    return row;
  });

  //  báo cho chủ shop. Gửi thư lỗi thì chỉ ghi log, không hủy việc đổi đã thành công.
  sendMail({
    to: user.email,
    subject: 'Tài khoản ngân hàng của shop vừa được thay đổi',
    text: `Tài khoản nhận tiền của shop ${shop.shop_name} đã đổi sang ${input.bank_name} ${maskAccount(input.bank_account_number)}.`,
    html: `<p>Xin chào ${user.fullname},</p>
           <p>Tài khoản ngân hàng nhận tiền của shop <b>${shop.shop_name}</b> vừa được đổi sang:
           <b>${input.bank_name} – ${maskAccount(input.bank_account_number)} – ${input.bank_account_name}</b>.</p>
           <p>Rút tiền sẽ tạm khóa 24 giờ. Nếu không phải bạn thực hiện, hãy đổi mật khẩu và liên hệ quản trị viên ngay.</p>`,
  }).catch((err) => console.error('Không gửi được email thông báo đổi ngân hàng:', err));

  return updated;
}
