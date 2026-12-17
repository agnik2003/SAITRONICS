import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import { getNotificationsHealthAndLogs } from '../services/notification.service';
import { sendSuccess } from '../utils/apiResponse';

export async function getAdminNotificationStatus(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const data = await getNotificationsHealthAndLogs();
  sendSuccess(res, data);
}
