import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import { issueCsrfToken } from '../middleware/csrf';
import {
  authenticateUser,
  clearAuthCookie,
  registerCustomer,
  requestPasswordReset,
  resetPasswordWithToken,
  setAuthCookie,
} from '../services/auth.service';
import { sendSuccess } from '../utils/apiResponse';

export async function getCsrfToken(_req: Request, res: Response): Promise<void> {
  const csrfToken = issueCsrfToken(res);
  sendSuccess(res, { csrfToken });
}

export async function register(req: Request, res: Response): Promise<void> {
  const { user, token } = await registerCustomer(req.body);
  setAuthCookie(res, token);
  issueCsrfToken(res);
  sendSuccess(res, { user }, 201, 'Registration successful');
}

export async function login(req: Request, res: Response): Promise<void> {
  const { user, token } = await authenticateUser({
    email: req.body.email,
    password: req.body.password,
    requireStaff: false,
  });
  setAuthCookie(res, token);
  issueCsrfToken(res);
  sendSuccess(res, { user }, 200, 'Login successful');
}

export async function adminLogin(req: Request, res: Response): Promise<void> {
  const { user, token } = await authenticateUser({
    email: req.body.email,
    password: req.body.password,
    requireStaff: true,
  });
  setAuthCookie(res, token);
  issueCsrfToken(res);
  sendSuccess(res, { user }, 200, 'Staff authentication successful');
}

export async function logout(_req: Request, res: Response): Promise<void> {
  clearAuthCookie(res);
  sendSuccess(res, { loggedOut: true }, 200, 'Logged out successfully');
}

export async function getMe(req: AuthenticatedRequest, res: Response): Promise<void> {
  sendSuccess(res, { user: req.user });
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
