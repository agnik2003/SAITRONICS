import nodemailer, { Transporter } from 'nodemailer';
import { env } from '../config/env';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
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

function isSmtpConfiguredNow(): boolean {
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
}

function buildSmtpTransporter(): Transporter {
  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
  });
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
    if (isSmtpConfiguredNow()) {
      const transporter = buildSmtpTransporter();
      let attempts = 0;
      let lastError = 'Unknown SMTP error';

      while (attempts < 2) {
        attempts += 1;
        try {
          const info = await transporter.sendMail({
            from: env.SMTP_FROM,
            to: message.to,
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
          lastError = err instanceof Error ? err.message : 'SMTP delivery failed';
          if (attempts < 2 && isTransientSmtpError(err)) {
            await sleep(250);
            continue;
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
      'SMTP credentials (SMTP_HOST, SMTP_USER, SMTP_PASS) are not configured in backend/.env';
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
  error?: string;
}> {
  if (!isSmtpConfiguredNow()) {
    return { configured: false, verified: false, error: 'SMTP credentials not set' };
  }
  try {
    const transporter = buildSmtpTransporter();
    await transporter.verify();
    return { configured: true, verified: true };
  } catch (err) {
    return {
      configured: true,
      verified: false,
      error: err instanceof Error ? err.message : 'SMTP verification failed',
    };
  }
}

export async function sendPasswordResetEmail(params: {
  to: string;
  name: string;
  resetUrl: string;
  expiresInMinutes: number;
}): Promise<EmailSendResult> {
  const { to, name, resetUrl, expiresInMinutes } = params;

  return emailChannel.send({
    to,
    subject: 'Reset Your Saitronics Account Password',
    text: `Hello ${name},\n\nWe received a request to reset your Saitronics password.\nUse this single-use link within ${expiresInMinutes} minutes:\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #252525; border: 1px solid #E9E9E9; border-radius: 8px; padding: 24px;">
        <h2 style="color: #B5122A; margin-top: 0;">Saitronics Password Reset</h2>
        <p>Hello ${name},</p>
        <p>We received a request to reset your password. This link is valid for <strong>${expiresInMinutes} minutes</strong> and can be used only once:</p>
        <p style="margin: 24px 0;">
          <a href="${resetUrl}" style="background: #B5122A; color: #FFFFFF; padding: 12px 20px; border-radius: 6px; text-decoration: none; font-weight: bold;">
            Reset Password
          </a>
        </p>
        <p style="font-size: 12px; color: #666666;">If you did not request this reset, please ignore this message.</p>
      </div>
    `,
  });
}

export async function sendRegistrationWelcomeEmail(params: {
  to: string;
  name: string;
  maskedPhone: string;
}): Promise<EmailSendResult> {
  const { to, name, maskedPhone } = params;
  return emailChannel.send({
    to,
    subject: 'Welcome to Saitronics — Your Verified Account Is Ready',
    text: `Hello ${name},\n\nYour Saitronics member account is now verified and active for phone ${maskedPhone}.\nYou can now manage delivery addresses, wishlist items, and OTP-secured checkout orders.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #252525; border: 1px solid #E9E9E9; border-radius: 8px; padding: 24px;">
        <h2 style="color: #B5122A; margin-top: 0;">Welcome to Saitronics</h2>
        <p>Hello <strong>${name}</strong>,</p>
        <p>Your account has been verified cleanly via SMS OTP for <strong>${maskedPhone}</strong>.</p>
        <p>You now have full access to your saved cart, wishlist, delivery addresses, and order tracking.</p>
      </div>
    `,
  });
}
