import nodemailer from 'nodemailer';
import { env } from '../config/env';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface NotificationChannel {
  readonly channelName: 'email' | 'sms' | 'whatsapp';
  send(message: EmailMessage): Promise<{ delivered: boolean; mode: 'smtp' | 'test-mock' }>;
}

export interface SentTestEmail extends EmailMessage {
  sentAt: string;
}

const testOutbox: SentTestEmail[] = [];

/**
 * Returns emails captured by the test mock mailer when SMTP is unconfigured.
 */
export function getTestMailOutbox(): readonly SentTestEmail[] {
  return testOutbox;
}

/**
 * Clears the in-memory test mail outbox between automated tests.
 */
export function clearTestMailOutbox(): void {
  testOutbox.length = 0;
}

class SmtpEmailChannel implements NotificationChannel {
  public readonly channelName = 'email' as const;

  private readonly transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });

  async send(message: EmailMessage): Promise<{ delivered: boolean; mode: 'smtp' }> {
    await this.transporter.sendMail({
      from: env.SMTP_FROM,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    return { delivered: true, mode: 'smtp' };
  }
}

class TestMockEmailChannel implements NotificationChannel {
  public readonly channelName = 'email' as const;

  async send(message: EmailMessage): Promise<{ delivered: boolean; mode: 'test-mock' }> {
    testOutbox.push({
      ...message,
      sentAt: new Date().toISOString(),
    });

    if (env.NODE_ENV !== 'test') {
      console.warn(
        `[TEST MAILER] SMTP credentials not configured. Mock email captured for ${message.to}: "${message.subject}"`
      );
    }

    return { delivered: true, mode: 'test-mock' };
  }
}

function createEmailChannel(): NotificationChannel {
  if (env.integrations.smtpConfigured) {
    return new SmtpEmailChannel();
  }
  return new TestMockEmailChannel();
}

export const emailChannel: NotificationChannel = createEmailChannel();

/**
 * Sends a password reset email with a single-use expiring link.
 */
export async function sendPasswordResetEmail(params: {
  to: string;
  name: string;
  resetUrl: string;
  expiresInMinutes: number;
}): Promise<{ delivered: boolean; mode: 'smtp' | 'test-mock' }> {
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
