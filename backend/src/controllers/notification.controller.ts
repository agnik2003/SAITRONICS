import crypto from 'crypto';
import { Request, Response } from 'express';
import { env } from '../config/env';
import { AuthenticatedRequest } from '../middleware/auth';
import { OtpVerification } from '../models/OtpVerification';
import {
  getNotificationsHealthAndLogs,
  updateSmsDeliveryWebhookStatus,
} from '../services/notification.service';
import { sendSuccess } from '../utils/apiResponse';
import { ForbiddenError } from '../utils/appError';

function verifyTwilioSignature(req: Request): boolean {
  if (!env.TWILIO_AUTH_TOKEN) return true;
  const sig = req.get('x-twilio-signature');
  if (!sig) return false;

  const fullUrl = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
  const body = (req.body || {}) as Record<string, string>;
  const sortedKeys = Object.keys(body).sort();
  let data = fullUrl;
  for (const key of sortedKeys) {
    data += key + body[key];
  }
  const expected = crypto
    .createHmac('sha1', env.TWILIO_AUTH_TOKEN)
    .update(data, 'utf8')
    .digest('base64');

  const bufA = Buffer.from(sig);
  const bufB = Buffer.from(expected);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function twilioSmsStatusWebhook(
  req: Request,
  res: Response
): Promise<void> {
  if (!verifyTwilioSignature(req)) {
    throw new ForbiddenError('Invalid Twilio webhook signature', 'INVALID_SMS_WEBHOOK_SIGNATURE');
  }

  const body = (req.body || {}) as Record<string, string>;
  const messageSid = body.MessageSid || body.SmsSid || '';
  const messageStatus = body.MessageStatus || body.SmsStatus || '';
  const errorMessage = body.ErrorMessage || body.ErrorCode;

  if (!messageSid || !messageStatus) {
    sendSuccess(res, { ignored: true });
    return;
  }

  const updated = await updateSmsDeliveryWebhookStatus({
    messageSid,
    messageStatus,
    errorMessage,
  });

  if (messageStatus.toLowerCase() === 'delivered' || messageStatus.toLowerCase() === 'failed') {
    await OtpVerification.updateOne(
      { smsMessageId: messageSid },
      {
        $set: {
          smsDeliveryStatus:
            messageStatus.toLowerCase() === 'delivered' ? 'delivered' : 'failed',
        },
      }
    );
  }

  sendSuccess(res, { updated, messageSid, messageStatus });
}

export async function getAdminNotificationStatus(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const data = await getNotificationsHealthAndLogs();
  sendSuccess(res, data);
}
