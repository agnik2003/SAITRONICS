import { NextFunction, Request, Response } from 'express';
import jwt, { JwtPayload } from 'jsonwebtoken';
import { env } from '../config/env';
import { User, UserRole } from '../models/User';
import { ForbiddenError, UnauthorizedError } from '../utils/appError';

export const AUTH_COOKIE_NAME = 'saitronics_token';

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
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token || typeof token !== 'string') {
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
      'name email phone isEmailVerified role isActive addresses'
    );
    if (!user) {
      res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
      next(new UnauthorizedError('Account not found'));
      return;
    }

    if (!user.isActive) {
      res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
      next(new ForbiddenError('Account has been disabled', 'ACCOUNT_DISABLED'));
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
    res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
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
        'name email phone isEmailVerified role isActive'
      );
      if (user && user.isActive) {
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
