// Quên mật khẩu: gửi mã OTP về email, nhập đúng mã thì đặt mật khẩu mới.
// Dùng chung lõi OTP ở lib/otp.ts với mục đích riêng 'reset' (mã xác thực email không dùng được ở đây).
import bcrypt from 'bcrypt';
import { prisma } from '../../lib/prisma';
import { sendMail, sendNotice } from '../../lib/mailer';
import { consumeOtp, issueOtp } from '../../lib/otp';
import { AppError } from '../../middlewares/errorHandler';
import { revokeAllRefreshTokens } from './auth.service';
import type { ResetPasswordInput } from './auth.schema';

// Luôn trả cùng một thông báo để người ngoài không dò được email nào đã đăng ký
const FORGOT_MESSAGE = 'Nếu email đã đăng ký, mã đặt lại mật khẩu đã được gửi tới hộp thư';

export async function forgotPassword(email: string) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id_user: true, email: true, fullname: true, email_verified: true, status: true },
  });
  // Chưa có tài khoản, chưa xác thực email (chưa từng đăng nhập được) hoặc bị khóa: không gửi gì
  if (!user || !user.email_verified || user.status === 'LOCKED') return { message: FORGOT_MESSAGE };

  const result = await issueOtp('reset', user.id_user, (otp) =>
    sendMail({
      to: user.email,
      subject: 'Mã đặt lại mật khẩu',
      text: `Mã đặt lại mật khẩu của bạn là ${otp}. Mã có hiệu lực trong 5 phút. Nếu bạn không yêu cầu, hãy bỏ qua email này.`,
      html: `<p>Xin chào ${user.fullname},</p>
             <p>Mã đặt lại mật khẩu của bạn là: <b style="font-size:20px;letter-spacing:4px">${otp}</b></p>
             <p>Mã có hiệu lực trong 5 phút. Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này.</p>`,
    }),
  );
  if (!result.sent) {
    throw new AppError(429, 'OTP_TOO_FREQUENT', `Vui lòng đợi ${result.retry_after} giây trước khi gửi lại mã`);
  }
  const { sent, ...info } = result;
  return { message: FORGOT_MESSAGE, ...info };
}

export async function resetPassword(input: ResetPasswordInput) {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id_user: true, email: true, fullname: true, email_verified: true, status: true },
  });
  // Không có tài khoản hợp lệ: báo giống mã hết hạn để không lộ thông tin
  if (!user || !user.email_verified || user.status === 'LOCKED') {
    throw new AppError(422, 'OTP_EXPIRED', 'Mã xác thực đã hết hạn hoặc chưa được gửi');
  }

  // Sai mã → 422 OTP_INVALID; sai quá 5 lần → 429, mã bị hủy
  await consumeOtp('reset', user.id_user, input.otp);

  const hash_password = await bcrypt.hash(input.new_password, 10);
  await prisma.user.update({ where: { id_user: user.id_user }, data: { hash_password } });

  // Đăng xuất mọi thiết bị: ai đang giữ phiên cũ (kể cả kẻ gian) phải đăng nhập lại bằng mật khẩu mới
  await revokeAllRefreshTokens(user.id_user);

  sendNotice(user, 'Mật khẩu đã được thay đổi', [
    'Mật khẩu tài khoản của bạn vừa được đặt lại. Mọi thiết bị đã bị đăng xuất.',
    'Nếu không phải bạn thực hiện, hãy đặt lại mật khẩu ngay và liên hệ quản trị viên.',
  ]);
  return { message: 'Đặt lại mật khẩu thành công, vui lòng đăng nhập bằng mật khẩu mới' };
}
