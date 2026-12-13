import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth';
import { authLimiter } from '../../middlewares/rateLimit';
import * as authController from './auth.controller';

export const authRoutes = Router();

// authLimiter (theo IP) cho các API dễ bị lạm dụng; /refresh và /logout không giới hạn chặt vì giao diện gọi /refresh mỗi lần tải trang

authRoutes.post('/register', authLimiter, authController.register);
authRoutes.post('/login', authLimiter, authController.login);
authRoutes.get('/me', requireAuth, authController.getMe);
authRoutes.post('/refresh', authController.refresh);
authRoutes.post('/logout', authController.logout);

// Xác thực email bằng OTP (chưa đăng nhập được nên không cần token)
authRoutes.post('/email/send-otp', authLimiter, authController.sendEmailOtp);
authRoutes.post('/email/verify', authLimiter, authController.verifyEmailOtp);

// Quên mật khẩu (chưa đăng nhập được nên không cần token)
authRoutes.post('/password/forgot', authLimiter, authController.forgotPassword);
authRoutes.post('/password/reset', authLimiter, authController.resetPassword);
