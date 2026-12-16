import { Router } from 'express';
import {
  forgotPassword,
  getCsrfToken,
  getMe,
  login,
  logout,
  register,
  resetPassword,
} from '../controllers/auth.controller';
import { requireAuth } from '../middleware/auth';
import { createLoginRateLimiter, createResetRateLimiter } from '../middleware/rateLimiter';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '../validators/auth.validator';

export interface AuthRouterOptions {
  loginMax?: number;
  resetMax?: number;
}

export function createAuthRouter(options: AuthRouterOptions = {}): Router {
  const router = Router();
  const loginLimiter = createLoginRateLimiter(options.loginMax);
  const resetLimiter = createResetRateLimiter(options.resetMax);

  router.get('/csrf-token', asyncHandler(getCsrfToken));
  router.get('/me', requireAuth, asyncHandler(getMe));

  router.post(
    '/register',
    loginLimiter,
    validate({ body: registerSchema }),
    asyncHandler(register)
  );
  router.post(
    '/login',
    loginLimiter,
    validate({ body: loginSchema }),
    asyncHandler(login)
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

  return router;
}
