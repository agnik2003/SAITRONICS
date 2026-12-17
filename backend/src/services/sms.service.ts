import { env } from '../config/env';
import { AppError } from '../utils/appError';
import { maskPhoneNumber } from '../utils/phone';

export interface SmsSendParams {
  to: string;
  body: string;
  isSensitiveOtp?: boolean;
}

export interface SmsSendResult {
  delivered: boolean;
  provider: 'twilio' | 'webhook' | 'test-mock' | 'unconfigured';
  status: 'accepted' | 'delivered' | 'failed';
  messageId?: string;
  attempts: number;
  error?: string;
}

export interface CapturedTestSms {
  to: string;
  body: string;
  sentAt: string;
}

const testSmsOutbox: CapturedTestSms[] = [];

export function getTestSmsOutbox(): readonly CapturedTestSms[] {
  return testSmsOutbox;
}

export function clearTestSmsOutbox(): void {
  testSmsOutbox.length = 0;
}

export function isTwilioConfigured(): boolean {
  return Boolean(
    env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM_NUMBER
  );
}

export function isWebhookSmsConfigured(): boolean {
  return Boolean(env.SMS_WEBHOOK_URL);
}

export function isSmsGatewayConfigured(): boolean {
  if (env.SMS_PROVIDER === 'twilio') return isTwilioConfigured();
  if (env.SMS_PROVIDER === 'webhook') return isWebhookSmsConfigured();
  return isTwilioConfigured() || isWebhookSmsConfigured();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function sendViaTwilio(params: SmsSendParams): Promise<SmsSendResult> {
  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(
    env.TWILIO_ACCOUNT_SID
  )}/Messages.json`;

  const authHeader = Buffer.from(
    `${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`
  ).toString('base64');

  const form = new URLSearchParams();
  form.set('To', params.to);
  form.set('From', env.TWILIO_FROM_NUMBER);
  form.set('Body', params.body);
  if (env.SMS_STATUS_CALLBACK_URL) {
    form.set('StatusCallback', env.SMS_STATUS_CALLBACK_URL);
  }

  let attempts = 0;
  let lastError = 'Twilio delivery failed';

  while (attempts < 3) {
    attempts += 1;
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
        signal: AbortSignal.timeout(6000),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        sid?: string;
        status?: string;
        message?: string;
        code?: number;
      };

      if (response.ok && payload.sid) {
        const mappedStatus =
          payload.status === 'delivered' ? 'delivered' : 'accepted';
        return {
          delivered: true,
          provider: 'twilio',
          status: mappedStatus,
          messageId: payload.sid,
          attempts,
        };
      }

      lastError =
        payload.message || `Twilio returned HTTP ${response.status}`;

      // Do not retry non-transient 4xx validation errors (except 429 rate limit)
      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        break;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Twilio request failed';
    }

    if (attempts < 3) {
      await sleep(250 * attempts);
    }
  }

  return {
    delivered: false,
    provider: 'twilio',
    status: 'failed',
    attempts,
    error: lastError,
  };
}

async function sendViaWebhook(params: SmsSendParams): Promise<SmsSendResult> {
  let attempts = 0;
  let lastError = 'SMS webhook delivery failed';

  while (attempts < 3) {
    attempts += 1;
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (env.SMS_WEBHOOK_AUTH_TOKEN) {
        headers.Authorization = `Bearer ${env.SMS_WEBHOOK_AUTH_TOKEN}`;
      }

      const response = await fetch(env.SMS_WEBHOOK_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          to: params.to,
          message: params.body,
        }),
        signal: AbortSignal.timeout(6000),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        messageId?: string;
        id?: string;
        status?: string;
        error?: string;
      };

      if (response.ok) {
        return {
          delivered: true,
          provider: 'webhook',
          status: payload.status === 'delivered' ? 'delivered' : 'accepted',
          messageId: payload.messageId || payload.id || `wh-${Date.now()}`,
          attempts,
        };
      }

      lastError = payload.error || `SMS webhook returned HTTP ${response.status}`;
      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        break;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'SMS webhook request error';
    }

    if (attempts < 3) {
      await sleep(250 * attempts);
    }
  }

  return {
    delivered: false,
    provider: 'webhook',
    status: 'failed',
    attempts,
    error: lastError,
  };
}

/**
 * Dispatches an SMS through the configured gateway (Twilio or authenticated webhook),
 * retrying transient failures and never exposing OTP values in production logs.
 */
export async function sendSms(params: SmsSendParams): Promise<SmsSendResult> {
  const maskedRecipient = maskPhoneNumber(params.to);

  if (env.SMS_PROVIDER === 'twilio' && isTwilioConfigured()) {
    const res = await sendViaTwilio(params);
    if (!res.delivered) {
      console.error(
        `[SMS ERROR] Twilio failed for ${maskedRecipient}: ${res.error}`
      );
    }
    return res;
  }

  if (env.SMS_PROVIDER === 'webhook' && isWebhookSmsConfigured()) {
    const res = await sendViaWebhook(params);
    if (!res.delivered) {
      console.error(
        `[SMS ERROR] Webhook SMS failed for ${maskedRecipient}: ${res.error}`
      );
    }
    return res;
  }

  if (env.SMS_PROVIDER === 'auto') {
    if (isTwilioConfigured()) {
      const res = await sendViaTwilio(params);
      if (!res.delivered) {
        console.error(
          `[SMS ERROR] Twilio failed for ${maskedRecipient}: ${res.error}`
        );
      }
      return res;
    }
    if (isWebhookSmsConfigured()) {
      const res = await sendViaWebhook(params);
      if (!res.delivered) {
        console.error(
          `[SMS ERROR] Webhook SMS failed for ${maskedRecipient}: ${res.error}`
        );
      }
      return res;
    }
  }

  // Only capture in-memory SMS during automated Vitest test execution when unconfigured
  if (env.NODE_ENV === 'test' && process.env.DISABLE_TEST_SMS_MOCK !== 'true') {
    testSmsOutbox.push({
      to: params.to,
      body: params.body,
      sentAt: new Date().toISOString(),
    });
    return {
      delivered: true,
      provider: 'test-mock',
      status: 'accepted',
      messageId: `test-sms-${testSmsOutbox.length}`,
      attempts: 1,
    };
  }

  const unconfiguredError =
    'SMS gateway is not configured. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER (or SMS_WEBHOOK_URL) in backend/.env.';
  console.error(
    `[SMS NOT SENT] ${unconfiguredError} (recipient: ${maskedRecipient}, otp=${Boolean(
      params.isSensitiveOtp
    )})`
  );
  return {
    delivered: false,
    provider: 'unconfigured',
    status: 'failed',
    attempts: 1,
    error: unconfiguredError,
  };
}

/**
 * Dispatches a mandatory security OTP SMS; rejects loudly if the SMS provider fails or is unconfigured.
 */
export async function sendOtpSms(params: {
  phone: string;
  otp: string;
  purposeLabel: string;
  expiresInMinutes: number;
}): Promise<SmsSendResult> {
  const result = await sendSms({
    to: params.phone,
    body: `Your Saitronics ${params.purposeLabel} OTP is ${params.otp}. Valid for ${params.expiresInMinutes} minutes. Do not share this code with anyone.`,
    isSensitiveOtp: true,
  });

  if (!result.delivered) {
    throw new AppError(
      result.error || 'Unable to deliver verification OTP SMS. Please check SMS gateway configuration.',
      result.provider === 'unconfigured' ? 503 : 502,
      result.provider === 'unconfigured' ? 'SMS_NOT_CONFIGURED' : 'SMS_DELIVERY_FAILED'
    );
  }

  return result;
}
