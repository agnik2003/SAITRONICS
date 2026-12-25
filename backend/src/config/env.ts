import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const booleanString = z
  .string()
  .optional()
  .default('false')
  .transform((val) => val.toLowerCase() === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  TZ: z.string().default('Asia/Kolkata'),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:3000'),

  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),

  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(8).max(15).default(12),
  COOKIE_SAME_SITE: z.enum(['lax', 'none', 'strict']).optional(),

  ENABLE_COD: booleanString,
  ENABLE_PAY_AT_STORE: booleanString,

  RAZORPAY_KEY_ID: z.string().optional().default(''),
  RAZORPAY_KEY_SECRET: z.string().optional().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(''),

  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),

  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(465),
  SMTP_SECURE: booleanString,
  SMTP_AUTH_METHOD: z.enum(['LOGIN', 'PLAIN']).default('LOGIN'),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM_NAME: z.string().optional().default(''),
  SMTP_FROM_EMAIL: z.string().optional().default(''),
  SMTP_FROM: z.string().optional().default(''),

  OTP_EXPIRES_MINUTES: z.coerce.number().int().min(1).max(30).default(5),
  OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().int().min(10).max(300).default(60),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(5),

  ML_SERVICE_URL: z.string().optional().default(''),
  ML_SERVICE_API_KEY: z.string().optional().default(''),

  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().optional().default('gemini-2.5-flash'),
  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_MODEL: z.string().optional().default('gpt-4o-mini'),

  GOOGLE_MAPS_API_KEY: z.string().optional().default(''),

  SUPER_ADMIN_EMAIL: z.string().email().optional().or(z.literal('')).default(''),
  SUPER_ADMIN_PASSWORD: z.string().optional().default(''),
  ADMIN_ORDER_EMAILS: z.string().optional().default(''),
  ADMIN_INQUIRY_EMAILS: z.string().optional().default(''),
  INQUIRY_CUSTOMER_CONFIRMATION_ENABLED: z
    .string()
    .optional()
    .default('true')
    .transform((val) => val.toLowerCase() !== 'false'),
  INQUIRY_DUPLICATE_WINDOW_MINUTES: z.coerce.number().int().min(1).max(1440).default(10),
});

export type CookieSameSiteMode = 'lax' | 'none' | 'strict';

export type EnvConfig = z.infer<typeof envSchema> & {
  SMTP_FROM: string;
  corsOrigins: string[];
  cookieSameSite: CookieSameSiteMode;
  cookieSecure: boolean;
  adminOrderEmails: string[];
  adminInquiryEmails: string[];
  integrations: {
    razorpayConfigured: boolean;
    cloudinaryConfigured: boolean;
    smtpConfigured: boolean;
    mlConfigured: boolean;
    aiConfigured: boolean;
    googleMapsConfigured: boolean;
  };
};

function resolveSmtpFrom(data: z.infer<typeof envSchema>): string {
  const explicitFrom = data.SMTP_FROM.trim();
  if (explicitFrom) return explicitFrom;

  const fromEmail = data.SMTP_FROM_EMAIL.trim() || data.SMTP_USER.trim();
  const fromName = data.SMTP_FROM_NAME.trim();

  if (fromEmail && fromName) {
    return `"${fromName.replace(/"/g, '')}" <${fromEmail}>`;
  }
  if (fromEmail) {
    return fromEmail;
  }
  return 'Saitronics <no-reply@saitronics.com>';
}

/**
 * Parses and validates environment variables against the application schema.
 */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): EnvConfig {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  const data = parsed.data;
  const hasRazorpayKeyId = Boolean(data.RAZORPAY_KEY_ID.trim());
  const hasRazorpayKeySecret = Boolean(data.RAZORPAY_KEY_SECRET.trim());
  if (hasRazorpayKeyId !== hasRazorpayKeySecret) {
    throw new Error(
      'Invalid environment configuration: RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must both be set or both be empty'
    );
  }

  const corsOrigins = data.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const cookieSecure = data.NODE_ENV === 'production';
  const cookieSameSite: CookieSameSiteMode =
    data.COOKIE_SAME_SITE ?? (data.NODE_ENV === 'production' ? 'none' : 'lax');

  const parsedAdminOrderEmails = data.ADMIN_ORDER_EMAILS.split(',')
    .map((addr) => addr.trim().toLowerCase())
    .filter(Boolean);

  for (const addr of parsedAdminOrderEmails) {
    if (!z.string().email().safeParse(addr).success) {
      throw new Error(`Invalid environment configuration: ADMIN_ORDER_EMAILS contains invalid email "${addr}"`);
    }
  }

  const adminOrderEmails = Array.from(
    new Set(
      parsedAdminOrderEmails.length > 0
        ? parsedAdminOrderEmails
        : data.SUPER_ADMIN_EMAIL.trim()
        ? [data.SUPER_ADMIN_EMAIL.trim().toLowerCase()]
        : []
    )
  );

  const parsedAdminInquiryEmails = data.ADMIN_INQUIRY_EMAILS.split(',')
    .map((addr) => addr.trim().toLowerCase())
    .filter(Boolean);

  for (const addr of parsedAdminInquiryEmails) {
    if (!z.string().email().safeParse(addr).success) {
      throw new Error(
        `Invalid environment configuration: ADMIN_INQUIRY_EMAILS contains invalid email "${addr}"`
      );
    }
  }

  const adminInquiryEmails = Array.from(
    new Set(
      parsedAdminInquiryEmails.length > 0
        ? parsedAdminInquiryEmails
        : adminOrderEmails
    )
  );

  return {
    ...data,
    SMTP_FROM: resolveSmtpFrom(data),
    corsOrigins,
    cookieSameSite,
    cookieSecure,
    adminOrderEmails,
    adminInquiryEmails,
    integrations: {
      razorpayConfigured: hasRazorpayKeyId && hasRazorpayKeySecret,
      cloudinaryConfigured: Boolean(
        data.CLOUDINARY_CLOUD_NAME && data.CLOUDINARY_API_KEY && data.CLOUDINARY_API_SECRET
      ),
      smtpConfigured: Boolean(data.SMTP_HOST && data.SMTP_USER && data.SMTP_PASS),
      mlConfigured: Boolean(data.ML_SERVICE_URL),
      aiConfigured: Boolean(data.GEMINI_API_KEY || data.OPENAI_API_KEY || data.ML_SERVICE_URL),
      googleMapsConfigured: Boolean(data.GOOGLE_MAPS_API_KEY),
    },
  };
}

export const env = loadEnv();

/**
 * Checks an incoming Origin header against configured CORS origins,
 * supporting exact matches and subdomain wildcards such as `https://*.vercel.app`.
 */
export function isOriginAllowed(
  origin: string | undefined,
  allowedOrigins: string[] = env.corsOrigins
): boolean {
  if (!origin) return true;
  const cleanOrigin = origin.trim().replace(/\/+$/, '');
  return allowedOrigins.some((pattern) => {
    const cleanPattern = pattern.trim().replace(/\/+$/, '');
    if (!cleanPattern) return false;
    if (cleanPattern === cleanOrigin) return true;
    if (cleanPattern.includes('*')) {
      const regexPattern = cleanPattern
        .split('*')
        .map((segment) => segment.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
        .join('[^/]+');
      return new RegExp(`^${regexPattern}$`, 'i').test(cleanOrigin);
    }
    return false;
  });
}
