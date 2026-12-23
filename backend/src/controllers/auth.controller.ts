import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import {
  ADMIN_AUTH_COOKIE_NAME,
  AUTH_COOKIE_NAME,
  AuthenticatedRequest,
} from '../middleware/auth';
import { issueCsrfToken } from '../middleware/csrf';
import { User } from '../models/User';
import {
  addUserAddress,
  authenticateUser,
  clearAuthCookie,
  deleteUserAddress,
  initiateCustomerPasswordLogin,
  listUserAddresses,
  requestCustomerLoginOtp,
  requestCustomerRegistrationOtp,
  requestPasswordReset,
  resendAuthOtp,
  resetPasswordWithToken,
  setAuthCookie,
  updateUserAddress,
  updateUserProfile,
  verifyCustomerLoginOtp,
  verifyCustomerRegistrationOtp,
} from '../services/auth.service';
import { sendSuccess } from '../utils/apiResponse';

export async function getCsrfToken(_req: Request, res: Response): Promise<void> {
  const csrfToken = issueCsrfToken(res);
  sendSuccess(res, { csrfToken });
}

export async function register(req: Request, res: Response): Promise<void> {
  const result = await requestCustomerRegistrationOtp(req.body);
  sendSuccess(
    res,
    result,
    200,
    `Verification OTP sent to ${result.maskedEmail}. Please verify within ${Math.round(
      result.expiresInSeconds / 60
    )} minutes.`
  );
}

export async function verifyRegistrationOtp(req: Request, res: Response): Promise<void> {
  const { user, token } = await verifyCustomerRegistrationOtp({
    verificationId: req.body.verificationId,
    email: req.body.email,
    otp: req.body.otp,
  });
  setAuthCookie(res, token);
  issueCsrfToken(res);
  sendSuccess(res, { user }, 201, 'Email verified and account created successfully');
}

export async function requestLoginOtp(req: Request, res: Response): Promise<void> {
  const result = await requestCustomerLoginOtp(req.body.email);
  sendSuccess(
    res,
    result,
    200,
    `Login OTP sent to ${result.maskedEmail}`
  );
}

export async function login(req: Request, res: Response): Promise<void> {
  const result = await initiateCustomerPasswordLogin({
    email: req.body.email,
    password: req.body.password,
  });
  sendSuccess(
    res,
    result,
    200,
    `Password verified. Enter the Email OTP sent to ${result.maskedEmail} to complete sign in.`
  );
}

export async function verifyLoginOtp(req: Request, res: Response): Promise<void> {
  const { user, token } = await verifyCustomerLoginOtp({
    verificationId: req.body.verificationId,
    email: req.body.email,
    otp: req.body.otp,
  });
  setAuthCookie(res, token);
  issueCsrfToken(res);
  sendSuccess(res, { user }, 200, 'Login verified successfully');
}

export async function resendOtp(req: Request, res: Response): Promise<void> {
  const result = await resendAuthOtp({
    verificationId: req.body.verificationId,
    email: req.body.email,
    purpose: req.body.purpose,
  });
  sendSuccess(res, result, 200, `A new OTP has been sent to ${result.maskedEmail}`);
}

export async function adminLogin(req: Request, res: Response): Promise<void> {
  const { user, token } = await authenticateUser({
    email: req.body.email,
    password: req.body.password,
    requireStaff: true,
  });
  setAuthCookie(res, token, ADMIN_AUTH_COOKIE_NAME);
  issueCsrfToken(res);
  sendSuccess(res, { user }, 200, 'Staff authentication successful');
}

export async function adminLogout(req: Request, res: Response): Promise<void> {
  const token = req.cookies?.[ADMIN_AUTH_COOKIE_NAME];
  if (typeof token === 'string' && token) {
    try {
      const decoded = jwt.verify(token, env.JWT_SECRET) as { sub?: string };
      if (decoded.sub) {
        await User.findByIdAndUpdate(decoded.sub, { $inc: { tokenVersion: 1 } });
      }
    } catch {
      // Clear cookie even if token was already invalid or expired
    }
  }
  clearAuthCookie(res, ADMIN_AUTH_COOKIE_NAME);
  sendSuccess(res, { loggedOut: true }, 200, 'Staff logged out successfully');
}

export async function logout(req: Request, res: Response): Promise<void> {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof token === 'string' && token) {
    try {
      const decoded = jwt.verify(token, env.JWT_SECRET) as { sub?: string };
      if (decoded.sub) {
        await User.findByIdAndUpdate(decoded.sub, { $inc: { tokenVersion: 1 } });
      }
    } catch {
      // Clear cookie even if token was already invalid or expired
    }
  }
  clearAuthCookie(res);
  sendSuccess(res, { loggedOut: true }, 200, 'Logged out successfully');
}

export async function getMe(req: AuthenticatedRequest, res: Response): Promise<void> {
  sendSuccess(res, { user: req.user });
}

export async function updateMe(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = await updateUserProfile(req.user!.id, req.body);
  sendSuccess(res, { user }, 200, 'Profile updated successfully');
}

export async function forgotPassword(req: Request, res: Response): Promise<void> {
  await requestPasswordReset(req.body.email);
  sendSuccess(
    res,
    { requested: true },
    200,
    'If an account with that email exists, a password reset link has been sent.'
  );
}

export async function resetPassword(req: Request, res: Response): Promise<void> {
  await resetPasswordWithToken({
    token: req.body.token,
    newPassword: req.body.password,
  });
  sendSuccess(res, { reset: true }, 200, 'Password reset successful. Please sign in.');
}

// ---------------- Customer Delivery Addresses ----------------

export async function getMyAddresses(req: AuthenticatedRequest, res: Response): Promise<void> {
  const addresses = await listUserAddresses(req.user!.id);
  sendSuccess(res, { addresses });
}

export async function createMyAddress(req: AuthenticatedRequest, res: Response): Promise<void> {
  const addresses = await addUserAddress(req.user!.id, req.body);
  sendSuccess(res, { addresses }, 201, 'Delivery address saved');
}

export async function patchMyAddress(req: AuthenticatedRequest, res: Response): Promise<void> {
  const addresses = await updateUserAddress(req.user!.id, req.params.addressId, req.body);
  sendSuccess(res, { addresses }, 200, 'Delivery address updated');
}

export async function removeMyAddress(req: AuthenticatedRequest, res: Response): Promise<void> {
  const addresses = await deleteUserAddress(req.user!.id, req.params.addressId);
  sendSuccess(res, { addresses }, 200, 'Delivery address removed');
}
