import { Router } from 'express';
import { twilioSmsStatusWebhook } from '../controllers/notification.controller';
import { asyncHandler } from '../utils/asyncHandler';

export function createNotificationRouter(): Router {
  const router = Router();
  router.post('/notifications/sms/webhook', asyncHandler(twilioSmsStatusWebhook));
  return router;
}
