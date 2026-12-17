import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { ForbiddenError } from '../utils/appError';

export const CSRF_COOKIE_NAME = 'saitronics_csrf';

const CSRF_EXEMPT_PATHS = new Set<string>([
  '/api/v1/payments/razorpay/webhook',
  '/api/payments/razorpay/webhook',
  '/api/v1/notifications/sms/webhook',
  '/api/notifications/sms/webhook',
]);

const SAFE_METHODS = new Set<string>(['GET', 'HEAD', 'OPTIONS']);

/**
 * Generates a cryptographically random CSRF token and sets the double-submit cookie.
 */
export function issueCsrfToken(res: Response): string {
  const token = crypto.randomBytes(32).toString('hex');
  res.cookie(CSRF_COOKIE_NAME, token, {
    httpOnly: false,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
  });
  return token;
}

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Enforces double-submit CSRF protection on all state-changing API requests.
 */
export function csrfProtection(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }

  if (CSRF_EXEMPT_PATHS.has(req.originalUrl.split('?')[0])) {
    next();
    return;
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.get('x-csrf-token');

  if (
    typeof cookieToken !== 'string' ||
    typeof headerToken !== 'string' ||
    !cookieToken ||
    !headerToken ||
    !timingSafeMatch(cookieToken, headerToken)
  ) {
    next(new ForbiddenError('Invalid or missing CSRF token', 'CSRF_TOKEN_INVALID'));
    return;
  }

  next();
}
