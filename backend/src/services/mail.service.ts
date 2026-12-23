import nodemailer, { Transporter } from 'nodemailer';
import { env } from '../config/env';
import { AppError } from '../utils/appError';

export type SmtpAuthMode = 'LOGIN' | 'PLAIN' | 'none';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
}

export interface EmailSendResult {
  delivered: boolean;
  mode: 'smtp' | 'test-mock' | 'unconfigured';
  status: 'accepted' | 'delivered' | 'failed';
  messageId?: string;
  attempts: number;
  error?: string;
}

export interface NotificationChannel {
  readonly channelName: 'email' | 'sms' | 'whatsapp';
  send(message: EmailMessage): Promise<EmailSendResult>;
}

export interface SentTestEmail extends EmailMessage {
  sentAt: string;
}

const testOutbox: SentTestEmail[] = [];

export function getTestMailOutbox(): readonly SentTestEmail[] {
  return testOutbox;
}

export function clearTestMailOutbox(): void {
  testOutbox.length = 0;
}

export function isSmtpConfigured(): boolean {
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
}

export function resolveActiveSmtpAuthMode(): SmtpAuthMode {
  if (!isSmtpConfigured()) return 'none';
  return env.SMTP_AUTH_METHOD === 'PLAIN' ? 'PLAIN' : 'LOGIN';
}

function scrubSmtpSecrets(rawMessage: string): string {
  let cleaned = rawMessage;
  if (env.SMTP_PASS && env.SMTP_PASS.length >= 4) {
    cleaned = cleaned.split(env.SMTP_PASS).join('[REDACTED]');
  }
  return cleaned;
}

let cachedPoolKey = '';
let cachedPoolTransporter: Transporter | null = null;

function getSmtpConfigKey(): string {
  return [
    env.SMTP_HOST,
    env.SMTP_PORT,
    env.SMTP_SECURE,
    env.SMTP_AUTH_METHOD || 'LOGIN',
    env.SMTP_USER,
    env.SMTP_PASS,
  ].join('|');
}

function resetPooledTransporter(): void {
  if (cachedPoolTransporter) {
    try {
      cachedPoolTransporter.close();
    } catch {
      // ignore close errors
    }
    cachedPoolTransporter = null;
    cachedPoolKey = '';
  }
}

function buildSmtpTransporter(pooled = true): Transporter {
  const baseOptions = {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    requireTLS: !env.SMTP_SECURE,
    authMethod: env.SMTP_AUTH_METHOD || 'LOGIN',
    tls: { minVersion: 'TLSv1.2' as const },
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
  };

  if (!pooled) {
    return nodemailer.createTransport(baseOptions);
  }

  const key = getSmtpConfigKey();
  if (cachedPoolTransporter && cachedPoolKey === key) {
    return cachedPoolTransporter;
  }

  resetPooledTransporter();
  cachedPoolKey = key;
  cachedPoolTransporter = nodemailer.createTransport({
    ...baseOptions,
    pool: true,
    maxConnections: 3,
    maxMessages: 50,
  });
  return cachedPoolTransporter;
}

/**
 * Pre-warms the pooled SMTP connection in the background at startup so first OTP sends fast.
 */
export async function warmSmtpPool(): Promise<void> {
  if (!isSmtpConfigured() || env.NODE_ENV === 'test') return;
  try {
    const transporter = buildSmtpTransporter(true);
    await transporter.verify();
  } catch {
    resetPooledTransporter();
  }
}

function isTransientSmtpError(error: unknown): boolean {
  const err = error as { code?: string; responseCode?: number };
  if (err?.responseCode && err.responseCode >= 400 && err.responseCode < 500) {
    return true;
  }
  return ['ETIMEDOUT', 'ECONNRESET', 'ESOCKET', 'EAI_AGAIN'].includes(err?.code || '');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class EmailServiceChannel implements NotificationChannel {
  public readonly channelName = 'email' as const;

  async send(message: EmailMessage): Promise<EmailSendResult> {
    if (isSmtpConfigured()) {
      let attempts = 0;
      let lastError = 'Unknown SMTP error';

      while (attempts < 2) {
        attempts += 1;
        const transporter = buildSmtpTransporter(true);
        try {
          const info = await transporter.sendMail({
            from: env.SMTP_FROM,
            to: message.to,
            replyTo: message.replyTo,
            subject: message.subject,
            text: message.text,
            html: message.html,
          });

          const rejectedList = Array.isArray(info.rejected) ? info.rejected : [];
          const acceptedCount = Array.isArray(info.accepted) ? info.accepted.length : 0;

          if (rejectedList.length > 0 && acceptedCount === 0) {
            throw new Error(
              `SMTP server rejected recipient(s): ${rejectedList.join(', ')}`
            );
          }

          return {
            delivered: true,
            mode: 'smtp',
            status: 'accepted',
            messageId: info.messageId,
            attempts,
          };
        } catch (err) {
          const rawMsg = err instanceof Error ? err.message : 'SMTP delivery failed';
          lastError = scrubSmtpSecrets(rawMsg);
          if (isTransientSmtpError(err)) {
            resetPooledTransporter();
            if (attempts < 2) {
              await sleep(250);
              continue;
            }
          }
          break;
        }
      }

      console.error(`[SMTP ERROR] Failed sending "${message.subject}" to ${message.to}: ${lastError}`);
      return {
        delivered: false,
        mode: 'smtp',
        status: 'failed',
        attempts,
        error: lastError,
      };
    }

    // Never pretend SMTP email succeeded in production or development when unconfigured.
    if (env.NODE_ENV === 'test') {
      testOutbox.push({
        ...message,
        sentAt: new Date().toISOString(),
      });
      return {
        delivered: true,
        mode: 'test-mock',
        status: 'accepted',
        messageId: `test-mail-${testOutbox.length}`,
        attempts: 1,
      };
    }

    const msg =
      'SMTP credentials (SMTP_HOST, SMTP_USER, SMTP_PASS) are missing in backend/.env';
    console.warn(`[EMAIL NOT SENT] ${msg} (intended for ${message.to}: "${message.subject}")`);
    return {
      delivered: false,
      mode: 'unconfigured',
      status: 'failed',
      attempts: 1,
      error: msg,
    };
  }
}

export const emailChannel: NotificationChannel = new EmailServiceChannel();

export async function verifySmtpConnection(): Promise<{
  configured: boolean;
  verified: boolean;
  authMode: SmtpAuthMode;
  error?: string;
}> {
  const authMode = resolveActiveSmtpAuthMode();
  if (authMode === 'none') {
    return {
      configured: false,
      verified: false,
      authMode,
      error: 'SMTP credentials not set',
    };
  }
  try {
    const transporter = buildSmtpTransporter(false);
    await transporter.verify();
    return { configured: true, verified: true, authMode };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'SMTP verification failed';
    return {
      configured: true,
      verified: false,
      authMode,
      error: scrubSmtpSecrets(rawMsg),
    };
  }
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendPasswordResetEmail(params: {
  to: string;
  name: string;
  resetUrl: string;
  expiresInMinutes: number;
}): Promise<EmailSendResult> {
  const { to, name, resetUrl, expiresInMinutes } = params;
  const safeName = escapeHtml(name);
  const safeResetUrl = escapeHtml(resetUrl);

  return emailChannel.send({
    to,
    subject: 'Reset Your Saitronics Account Password',
    text: `Hello ${name},\n\nWe received a request to reset your Saitronics password.\nUse this single-use link within ${expiresInMinutes} minutes:\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #252525; border: 1px solid #E9E9E9; border-radius: 8px; padding: 24px;">
        <h2 style="color: #B5122A; margin-top: 0;">Saitronics Password Reset</h2>
        <p>Hello ${safeName},</p>
        <p>We received a request to reset your password. This link is valid for <strong>${expiresInMinutes} minutes</strong> and can be used only once:</p>
        <p style="margin: 24px 0;">
          <a href="${safeResetUrl}" style="background: #B5122A; color: #FFFFFF; padding: 12px 20px; border-radius: 6px; text-decoration: none; font-weight: bold;">
            Reset Password
          </a>
        </p>
        <p style="font-size: 12px; color: #666666;">If you did not request this reset, please ignore this message.</p>
      </div>
    `,
  });
}

export async function sendOtpEmail(params: {
  to: string;
  recipientName?: string;
  otp: string;
  purposeLabel: string;
  expiresInMinutes: number;
}): Promise<EmailSendResult> {
  const greeting = params.recipientName ? `Hello ${params.recipientName},` : 'Hello,';
  const safeGreeting = escapeHtml(greeting);
  const safePurpose = escapeHtml(params.purposeLabel);

  const result = await emailChannel.send({
    to: params.to,
    subject: `Your Saitronics ${params.purposeLabel} Verification Code`,
    text: `${greeting}\n\nYour 6-digit verification code for ${params.purposeLabel} is: ${params.otp}\n\nThis code is valid for ${params.expiresInMinutes} minutes and can be used only once. Do not share this code with anyone.\n\nIf you did not initiate this request, you can safely ignore this email.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #252525; background: #FFFFFF; border: 1px solid #E9E9E9; border-radius: 10px; overflow: hidden;">
        <div style="background: #B5122A; color: #FFFFFF; padding: 16px 24px;">
          <div style="font-size: 11px; letter-spacing: 2px; text-transform: uppercase; opacity: 0.9;">Saitronics Security Verification</div>
          <h2 style="margin: 4px 0 0 0; font-size: 18px; text-transform: capitalize;">${safePurpose} OTP</h2>
        </div>
        <div style="padding: 24px;">
          <p style="font-size: 14px; margin-top: 0;">${safeGreeting}</p>
          <p style="font-size: 13px; color: #444444; line-height: 1.5;">
            Use the single-use verification code below for <strong>${safePurpose}</strong>:
          </p>
          <div style="margin: 22px 0; padding: 18px; background: #FFF1F2; border: 1px solid #B5122A; border-radius: 8px; text-align: center;">
            <span style="font-family: 'Courier New', monospace; font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #B5122A;">
              ${params.otp}
            </span>
          </div>
          <p style="font-size: 12px; color: #666666; line-height: 1.5;">
            This code expires in <strong>${params.expiresInMinutes} minutes</strong> and works only once. Never share this OTP with anyone.
          </p>
        </div>
      </div>
    `,
  });

  if (!result.delivered) {
    if (result.mode === 'unconfigured') {
      throw new AppError(
        result.error || 'Email service is not configured for OTP delivery',
        503,
        'SMTP_NOT_CONFIGURED'
      );
    }
    throw new AppError(
      result.error || 'Failed to deliver verification OTP email via SMTP',
      502,
      'EMAIL_DELIVERY_FAILED'
    );
  }

  return result;
}

export async function sendRegistrationWelcomeEmail(params: {
  to: string;
  name: string;
}): Promise<EmailSendResult> {
  const { to, name } = params;
  const safeName = escapeHtml(name);
  const safeTo = escapeHtml(to);
  return emailChannel.send({
    to,
    subject: 'Welcome to Saitronics — Your Verified Account Is Ready',
    text: `Hello ${name},\n\nYour Saitronics member account is now verified and active for ${to}.\nYou can now manage delivery addresses, wishlist items, and email OTP-secured checkout orders.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #252525; border: 1px solid #E9E9E9; border-radius: 8px; padding: 24px;">
        <h2 style="color: #B5122A; margin-top: 0;">Welcome to Saitronics</h2>
        <p>Hello <strong>${safeName}</strong>,</p>
        <p>Your account has been verified via Email OTP for <strong>${safeTo}</strong>.</p>
        <p>You now have full access to your saved cart, wishlist, delivery addresses, and order tracking.</p>
      </div>
    `,
  });
}
