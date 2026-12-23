import { Router } from 'express';
import {
  createMyAddress,
  forgotPassword,
  getCsrfToken,
  getMe,
  getMyAddresses,
  login,
  logout,
  patchMyAddress,
  register,
  removeMyAddress,
  requestLoginOtp,
  resendOtp,
  resetPassword,
  updateMe,
  verifyLoginOtp,
  verifyRegistrationOtp,
} from '../controllers/auth.controller';
import { requireAuth } from '../middleware/auth';
import {
  createLoginRateLimiter,
  createOtpRateLimiter,
  createResetRateLimiter,
} from '../middleware/rateLimiter';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import {
  addressIdParamsSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  requestLoginOtpSchema,
  resendAuthOtpSchema,
  resetPasswordSchema,
  updateProfileSchema,
  updateUserAddressSchema,
  userAddressSchema,
  verifyLoginOtpSchema,
  verifyRegistrationOtpSchema,
} from '../validators/auth.validator';

export interface AuthRouterOptions {
  loginMax?: number;
  resetMax?: number;
  otpMax?: number;
}

export function createAuthRouter(options: AuthRouterOptions = {}): Router {
  const router = Router();
  const loginLimiter = createLoginRateLimiter(options.loginMax);
  const resetLimiter = createResetRateLimiter(options.resetMax);
  const otpLimiter = createOtpRateLimiter(options.otpMax);

  router.get('/csrf-token', asyncHandler(getCsrfToken));
  router.get('/me', requireAuth, asyncHandler(getMe));
  router.patch(
    '/me',
    requireAuth,
    validate({ body: updateProfileSchema }),
    asyncHandler(updateMe)
  );

  // Registration + Phone OTP Verification
  router.post(
    '/register',
    loginLimiter,
    otpLimiter,
    validate({ body: registerSchema }),
    asyncHandler(register)
  );
  router.post(
    '/register/verify-otp',
    otpLimiter,
    validate({ body: verifyRegistrationOtpSchema }),
    asyncHandler(verifyRegistrationOtp)
  );

  // Login + Mandatory Phone OTP Verification
  router.post(
    '/login',
    loginLimiter,
    otpLimiter,
    validate({ body: loginSchema }),
    asyncHandler(login)
  );
  router.post(
    '/login/request-otp',
    loginLimiter,
    otpLimiter,
    validate({ body: requestLoginOtpSchema }),
    asyncHandler(requestLoginOtp)
  );
  router.post(
    '/login/verify-otp',
    otpLimiter,
    validate({ body: verifyLoginOtpSchema }),
    asyncHandler(verifyLoginOtp)
  );
  router.post(
    '/otp/resend',
    otpLimiter,
    validate({ body: resendAuthOtpSchema }),
    asyncHandler(resendOtp)
  );

  router.post('/logout', asyncHandler(logout));

  router.post(
    '/forgot-password',
    resetLimiter,
    validate({ body: forgotPasswordSchema }),
    asyncHandler(forgotPassword)
  );
  router.post(
    '/reset-password',
    resetLimiter,
    validate({ body: resetPasswordSchema }),
    asyncHandler(resetPassword)
  );

  // Customer Saved Delivery Addresses (Authenticated only)
  router.get('/addresses', requireAuth, asyncHandler(getMyAddresses));
  router.post(
    '/addresses',
    requireAuth,
    validate({ body: userAddressSchema }),
    asyncHandler(createMyAddress)
  );
  router.patch(
    '/addresses/:addressId',
    requireAuth,
    validate({ params: addressIdParamsSchema, body: updateUserAddressSchema }),
    asyncHandler(patchMyAddress)
  );
  router.delete(
    '/addresses/:addressId',
    requireAuth,
    validate({ params: addressIdParamsSchema }),
    asyncHandler(removeMyAddress)
  );

  return router;
}
