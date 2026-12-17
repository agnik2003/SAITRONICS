import crypto from 'crypto';
import fs from 'fs';
import jwt from 'jsonwebtoken';
import nodemailer, { Transporter } from 'nodemailer';
import { env } from '../config/env';
import { AppError } from '../utils/appError';

export type SmtpAuthMode = 'oauth2' | 'password' | 'none';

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

interface CachedOAuthToken {
  cacheKey: string;
  accessToken: string;
  expiresAtMs: number;
}

const testOutbox: SentTestEmail[] = [];
let cachedOAuthToken: CachedOAuthToken | null = null;

export function getTestMailOutbox(): readonly SentTestEmail[] {
  return testOutbox;
}

export function clearTestMailOutbox(): void {
  testOutbox.length = 0;
}

export function clearSmtpOAuthTokenCache(): void {
  cachedOAuthToken = null;
}

function hasOAuth2CertificateCredential(): boolean {
  return Boolean(
    env.SMTP_OAUTH_CERT_THUMBPRINT &&
      (env.SMTP_OAUTH_PRIVATE_KEY || env.SMTP_OAUTH_PRIVATE_KEY_PATH)
  );
}

export function isOAuth2SmtpConfigured(): boolean {
  return Boolean(
    env.SMTP_HOST &&
      env.SMTP_USER &&
      env.SMTP_OAUTH_TENANT_ID &&
      env.SMTP_OAUTH_CLIENT_ID &&
      (env.SMTP_OAUTH_CLIENT_SECRET ||
        env.SMTP_OAUTH_REFRESH_TOKEN ||
        hasOAuth2CertificateCredential())
  );
}

export function isPasswordSmtpConfigured(): boolean {
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
}

export function resolveActiveSmtpAuthMode(): SmtpAuthMode {
  if (!env.SMTP_HOST || !env.SMTP_USER) return 'none';
  if (env.SMTP_AUTH_MODE === 'oauth2') {
    return isOAuth2SmtpConfigured() ? 'oauth2' : 'none';
  }
  if (env.SMTP_AUTH_MODE === 'password') {
    return isPasswordSmtpConfigured() ? 'password' : 'none';
  }
  if (isOAuth2SmtpConfigured()) return 'oauth2';
  if (isPasswordSmtpConfigured()) return 'password';
  return 'none';
}

export function isSmtpConfigured(): boolean {
  return resolveActiveSmtpAuthMode() !== 'none';
}

function scrubSmtpSecrets(rawMessage: string, extraToken?: string): string {
  let cleaned = rawMessage;
  const secrets = [
    env.SMTP_PASS,
    env.SMTP_OAUTH_CLIENT_SECRET,
    env.SMTP_OAUTH_REFRESH_TOKEN,
    env.SMTP_OAUTH_PRIVATE_KEY,
    cachedOAuthToken?.accessToken,
    extraToken,
  ].filter((v): v is string => Boolean(v && v.length >= 6));

  for (const secret of secrets) {
    cleaned = cleaned.split(secret).join('[REDACTED]');
  }
  return cleaned.replace(/Bearer\s+[A-Za-z0-9\-_.]+/gi, 'Bearer [REDACTED]');
}

function resolvePrivateKeyPem(): string {
  if (env.SMTP_OAUTH_PRIVATE_KEY) {
    return env.SMTP_OAUTH_PRIVATE_KEY.replace(/\\n/g, '\n').trim();
  }
  if (env.SMTP_OAUTH_PRIVATE_KEY_PATH) {
    return fs.readFileSync(env.SMTP_OAUTH_PRIVATE_KEY_PATH, 'utf8').trim();
  }
  throw new Error('OAuth2 private key is not configured');
}

function encodeThumbprintX5t(thumbprint: string): string {
  const clean = thumbprint.replace(/[:\s]/g, '').trim();
  if (/^[0-9a-fA-F]{40}$/.test(clean) || /^[0-9a-fA-F]{64}$/.test(clean)) {
    return Buffer.from(clean, 'hex').toString('base64url');
  }
  return clean;
}

function buildClientAssertionJwt(tokenEndpoint: string): string {
  const privateKey = resolvePrivateKeyPem();
  const x5t = encodeThumbprintX5t(env.SMTP_OAUTH_CERT_THUMBPRINT);
  const nowSec = Math.floor(Date.now() / 1000);

  return jwt.sign(
    {
      aud: tokenEndpoint,
      iss: env.SMTP_OAUTH_CLIENT_ID,
      sub: env.SMTP_OAUTH_CLIENT_ID,
      jti: crypto.randomUUID(),
      nbf: nowSec - 30,
      iat: nowSec,
      exp: nowSec + 300,
    },
    privateKey,
    {
      algorithm: 'RS256',
      header: {
        alg: 'RS256',
        typ: 'JWT',
        x5t,
      },
    }
  );
}

/**
 * Acquires and caches a Microsoft Entra ID OAuth2 access token for SMTP XOAUTH2 authentication
 * using Client Credentials (secret or X.509 certificate) or Delegated Refresh Token grant.
 */
export async function acquireEntraSmtpAccessToken(forceRefresh = false): Promise<string> {
  const grantType = env.SMTP_OAUTH_REFRESH_TOKEN ? 'refresh_token' : 'client_credentials';
  const cacheKey = `${env.SMTP_OAUTH_TENANT_ID}:${env.SMTP_OAUTH_CLIENT_ID}:${env.SMTP_USER}:${grantType}`;

  if (
    !forceRefresh &&
    cachedOAuthToken &&
    cachedOAuthToken.cacheKey === cacheKey &&
    cachedOAuthToken.expiresAtMs - 60_000 > Date.now()
  ) {
    return cachedOAuthToken.accessToken;
  }

  const tokenEndpoint = `https://login.microsoftonline.com/${encodeURIComponent(
    env.SMTP_OAUTH_TENANT_ID
  )}/oauth2/v2.0/token`;

  const body = new URLSearchParams();
  body.set('client_id', env.SMTP_OAUTH_CLIENT_ID);

  if (env.SMTP_OAUTH_REFRESH_TOKEN) {
    body.set('grant_type', 'refresh_token');
    body.set('refresh_token', env.SMTP_OAUTH_REFRESH_TOKEN);
    body.set(
      'scope',
      env.SMTP_OAUTH_SCOPE === 'https://outlook.office365.com/.default'
        ? 'https://outlook.office.com/SMTP.Send offline_access'
        : env.SMTP_OAUTH_SCOPE
    );
    if (env.SMTP_OAUTH_CLIENT_SECRET) {
      body.set('client_secret', env.SMTP_OAUTH_CLIENT_SECRET);
    }
  } else {
    body.set('grant_type', 'client_credentials');
    body.set('scope', env.SMTP_OAUTH_SCOPE || 'https://outlook.office365.com/.default');
    if (hasOAuth2CertificateCredential()) {
      body.set('client_assertion_type', 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer');
      body.set('client_assertion', buildClientAssertionJwt(tokenEndpoint));
    } else if (env.SMTP_OAUTH_CLIENT_SECRET) {
      body.set('client_secret', env.SMTP_OAUTH_CLIENT_SECRET);
    } else {
      throw new Error(
        'Microsoft Entra ID OAuth2 requires SMTP_OAUTH_CLIENT_SECRET, certificate credentials, or SMTP_OAUTH_REFRESH_TOKEN'
      );
    }
  }

  const response = await fetch(tokenEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal: AbortSignal.timeout(8000),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };

  if (!response.ok || !payload.access_token) {
    const rawReason =
      payload.error_description ||
      payload.error ||
      `Entra ID token endpoint returned HTTP ${response.status}`;
    throw new Error(scrubSmtpSecrets(rawReason));
  }

  const ttlSeconds = Number(payload.expires_in) > 60 ? Number(payload.expires_in) : 3600;
  cachedOAuthToken = {
    cacheKey,
    accessToken: payload.access_token,
    expiresAtMs: Date.now() + ttlSeconds * 1000,
  };

  return payload.access_token;
}

async function buildSmtpTransporter(forceRefreshToken = false): Promise<{
  transporter: Transporter;
  authMode: Exclude<SmtpAuthMode, 'none'>;
  accessTokenUsed?: string;
}> {
  const authMode = resolveActiveSmtpAuthMode();
  if (authMode === 'none') {
    throw new Error('SMTP authentication is not configured');
  }

  const baseConfig = {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    requireTLS: !env.SMTP_SECURE,
    tls: { minVersion: 'TLSv1.2' as const },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
  };

  if (authMode === 'oauth2') {
    const accessToken = await acquireEntraSmtpAccessToken(forceRefreshToken);
    return {
      authMode: 'oauth2',
      accessTokenUsed: accessToken,
      transporter: nodemailer.createTransport({
        ...baseConfig,
        auth: {
          type: 'OAuth2',
          user: env.SMTP_USER,
          accessToken,
        },
      }),
    };
  }

  return {
    authMode: 'password',
    transporter: nodemailer.createTransport({
      ...baseConfig,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    }),
  };
}

function isTransientSmtpError(error: unknown): boolean {
  const err = error as { code?: string; responseCode?: number };
  if (err?.responseCode && err.responseCode >= 400 && err.responseCode < 500) {
    return true;
  }
  return ['ETIMEDOUT', 'ECONNRESET', 'ESOCKET', 'EAI_AGAIN'].includes(err?.code || '');
}

function isAuthError(error: unknown): boolean {
  const err = error as { code?: string; responseCode?: number };
  return err?.code === 'EAUTH' || err?.responseCode === 535;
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
      let forceRefreshToken = false;

      while (attempts < 2) {
        attempts += 1;
        let accessTokenUsed: string | undefined;
        try {
          const built = await buildSmtpTransporter(forceRefreshToken);
          accessTokenUsed = built.accessTokenUsed;

          const info = await built.transporter.sendMail({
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
          const rawMsg = err instanceof Error ? err.message : 'SMTP delivery failed';
          lastError = scrubSmtpSecrets(rawMsg, accessTokenUsed);

          // If cached OAuth2 token was rejected, invalidate cache and refresh once
          if (attempts < 2 && resolveActiveSmtpAuthMode() === 'oauth2' && isAuthError(err)) {
            clearSmtpOAuthTokenCache();
            forceRefreshToken = true;
            await sleep(250);
            continue;
          }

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
      'SMTP credentials or Entra ID OAuth2 configuration are missing in backend/.env';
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
      error: 'SMTP credentials or Entra OAuth2 config not set',
    };
  }
  let accessTokenUsed: string | undefined;
  try {
    const built = await buildSmtpTransporter(false);
    accessTokenUsed = built.accessTokenUsed;
    await built.transporter.verify();
    return { configured: true, verified: true, authMode };
  } catch (err) {
    if (authMode === 'oauth2' && isAuthError(err)) {
      clearSmtpOAuthTokenCache();
    }
    const rawMsg = err instanceof Error ? err.message : 'SMTP verification failed';
    return {
      configured: true,
      verified: false,
      authMode,
      error: scrubSmtpSecrets(rawMsg, accessTokenUsed),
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

export async function sendOtpEmail(params: {
  to: string;
  recipientName?: string;
  otp: string;
  purposeLabel: string;
  expiresInMinutes: number;
}): Promise<EmailSendResult> {
  const greeting = params.recipientName ? `Hello ${params.recipientName},` : 'Hello,';
  const safeGreeting = greeting.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const safePurpose = params.purposeLabel.replace(/</g, '&lt;').replace(/>/g, '&gt;');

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
  const safeName = name.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return emailChannel.send({
    to,
    subject: 'Welcome to Saitronics — Your Verified Account Is Ready',
    text: `Hello ${name},\n\nYour Saitronics member account is now verified and active for ${to}.\nYou can now manage delivery addresses, wishlist items, and email OTP-secured checkout orders.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #252525; border: 1px solid #E9E9E9; border-radius: 8px; padding: 24px;">
        <h2 style="color: #B5122A; margin-top: 0;">Welcome to Saitronics</h2>
        <p>Hello <strong>${safeName}</strong>,</p>
        <p>Your account has been verified via Email OTP for <strong>${to}</strong>.</p>
        <p>You now have full access to your saved cart, wishlist, delivery addresses, and order tracking.</p>
      </div>
    `,
  });
}
