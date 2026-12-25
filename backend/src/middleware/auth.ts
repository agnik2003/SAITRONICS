import { NextFunction, Request, Response } from 'express';
import jwt, { JwtPayload } from 'jsonwebtoken';
import { env } from '../config/env';
import { User, UserRole } from '../models/User';
import { ForbiddenError, UnauthorizedError } from '../utils/appError';

export const AUTH_COOKIE_NAME = 'saitronics_token';
export const ADMIN_AUTH_COOKIE_NAME = 'saitronics_admin_token';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  isEmailVerified?: boolean;
  role: UserRole;
  isActive: boolean;
  addresses?: unknown[];
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

interface TokenPayload extends JwtPayload {
  sub: string;
  role: UserRole;
  tv?: number;
}

function clearAuthCookieWithAttrs(
  res: Response,
  cookieName: string = AUTH_COOKIE_NAME
): void {
  res.clearCookie(cookieName, {
    httpOnly: true,
    sameSite: env.cookieSameSite,
    secure: env.cookieSecure,
    path: '/',
  });
}

function resolveRequestAuthCookie(req: Request): {
  token?: string;
  cookieName: string;
} {
  const pathStr = (req.originalUrl || req.baseUrl || req.path || '').toLowerCase();
  const isAdminPath =
    pathStr.startsWith('/api/v1/admin') ||
    pathStr.startsWith('/api/admin') ||
    pathStr.startsWith('/admin');

  if (isAdminPath) {
    const adminToken = req.cookies?.[ADMIN_AUTH_COOKIE_NAME];
    if (typeof adminToken === 'string' && adminToken) {
      return { token: adminToken, cookieName: ADMIN_AUTH_COOKIE_NAME };
    }
    if (env.NODE_ENV === 'test') {
      const testToken = req.cookies?.[AUTH_COOKIE_NAME];
      if (typeof testToken === 'string' && testToken) {
        return { token: testToken, cookieName: AUTH_COOKIE_NAME };
      }
    }
    return { cookieName: ADMIN_AUTH_COOKIE_NAME };
  }

  const customerToken = req.cookies?.[AUTH_COOKIE_NAME];
  return {
    token: typeof customerToken === 'string' && customerToken ? customerToken : undefined,
    cookieName: AUTH_COOKIE_NAME,
  };
}

/**
 * Verifies the httpOnly JWT cookie, loads the live user record from MongoDB,
 * and rejects disabled or deleted accounts immediately.
 */
export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const { token, cookieName } = resolveRequestAuthCookie(req);
  if (!token) {
    next(new UnauthorizedError('Authentication required'));
    return;
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as TokenPayload;
    if (!decoded.sub) {
      next(new UnauthorizedError('Invalid authentication token'));
      return;
    }

    const user = await User.findById(decoded.sub).select(
      'name email phone isEmailVerified role isActive addresses tokenVersion'
    );
    if (!user) {
      clearAuthCookieWithAttrs(res, cookieName);
      next(new UnauthorizedError('Account not found'));
      return;
    }

    if (!user.isActive) {
      clearAuthCookieWithAttrs(res, cookieName);
      next(new ForbiddenError('Account has been disabled', 'ACCOUNT_DISABLED'));
      return;
    }

    if ((decoded.tv ?? 0) !== (user.tokenVersion ?? 0)) {
      clearAuthCookieWithAttrs(res, cookieName);
      next(new UnauthorizedError('Session invalidated; please sign in again'));
      return;
    }

    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      phone: user.phone,
      isEmailVerified: user.isEmailVerified,
      role: user.role,
      isActive: user.isActive,
      addresses: user.addresses || [],
    };

    next();
  } catch {
    clearAuthCookieWithAttrs(res, cookieName);
    next(new UnauthorizedError('Invalid or expired authentication token'));
  }
}

/**
 * Attaches req.user if a valid auth cookie is present, without blocking guests.
 */
export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token || typeof token !== 'string') {
    next();
    return;
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as TokenPayload;
    if (decoded.sub) {
      const user = await User.findById(decoded.sub).select(
        'name email phone isEmailVerified role isActive tokenVersion'
      );
      if (user && user.isActive && (decoded.tv ?? 0) === (user.tokenVersion ?? 0)) {
        req.user = {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          phone: user.phone,
          isEmailVerified: user.isEmailVerified,
          role: user.role,
          isActive: user.isActive,
        };
      }
    }
  } catch {
    // Ignore invalid/expired cookie on guest-accessible routes
  }

  next();
}

/**
 * Restricts route access to users holding one of the permitted roles.
 */
export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new ForbiddenError('You do not have permission to perform this action'));
      return;
    }

    next();
  };
}
