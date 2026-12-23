import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import {
  getNotificationsHealthAndLogs,
  sendAdminTestOrderEmail,
} from '../services/notification.service';
import { AppError } from '../utils/appError';
import { sendSuccess } from '../utils/apiResponse';

export async function getAdminNotificationStatus(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const data = await getNotificationsHealthAndLogs();
  sendSuccess(res, data);
}

export async function postAdminTestOrderEmail(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const result = await sendAdminTestOrderEmail();
  if (result.recipients.length === 0) {
    throw new AppError(
      'No admin order email recipients configured. Set ADMIN_ORDER_EMAILS or SUPER_ADMIN_EMAIL.',
      400,
      'ADMIN_EMAIL_NOT_CONFIGURED'
    );
  }
  const allDelivered = result.results.every((r) => r.delivered);
  sendSuccess(
    res,
    result,
    allDelivered ? 200 : 502,
    allDelivered
      ? `Test email accepted by SMTP for ${result.recipients.length} recipient(s)`
      : 'One or more test email deliveries failed'
  );
}
