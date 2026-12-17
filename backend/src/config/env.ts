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

  ENABLE_COD: booleanString,
  ENABLE_PAY_AT_STORE: booleanString,

  RAZORPAY_KEY_ID: z.string().optional().default(''),
  RAZORPAY_KEY_SECRET: z.string().optional().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(''),

  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),

  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: booleanString,
  SMTP_AUTH_MODE: z.enum(['auto', 'oauth2', 'password']).default('auto'),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM_NAME: z.string().optional().default(''),
  SMTP_FROM_EMAIL: z.string().optional().default(''),
  SMTP_FROM: z.string().optional().default(''),
  SMTP_OAUTH_TENANT_ID: z.string().optional().default(''),
  SMTP_OAUTH_CLIENT_ID: z.string().optional().default(''),
  SMTP_OAUTH_CLIENT_SECRET: z.string().optional().default(''),
  SMTP_OAUTH_CERT_THUMBPRINT: z.string().optional().default(''),
  SMTP_OAUTH_PRIVATE_KEY: z.string().optional().default(''),
  SMTP_OAUTH_PRIVATE_KEY_PATH: z.string().optional().default(''),
  SMTP_OAUTH_REFRESH_TOKEN: z.string().optional().default(''),
  SMTP_OAUTH_SCOPE: z.string().optional().default('https://outlook.office365.com/.default'),

  OTP_EXPIRES_MINUTES: z.coerce.number().int().min(1).max(30).default(5),
  OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().int().min(10).max(300).default(60),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(5),

  ML_SERVICE_URL: z.string().optional().default(''),
  ML_SERVICE_API_KEY: z.string().optional().default(''),

  GOOGLE_MAPS_API_KEY: z.string().optional().default(''),

  SUPER_ADMIN_EMAIL: z.string().email().optional().or(z.literal('')).default(''),
  SUPER_ADMIN_PASSWORD: z.string().optional().default(''),
});

export type EnvConfig = z.infer<typeof envSchema> & {
  SMTP_FROM: string;
  corsOrigins: string[];
  integrations: {
    razorpayConfigured: boolean;
    cloudinaryConfigured: boolean;
    smtpConfigured: boolean;
    mlConfigured: boolean;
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
  const corsOrigins = data.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    ...data,
    SMTP_FROM: resolveSmtpFrom(data),
    corsOrigins,
    integrations: {
      razorpayConfigured: Boolean(data.RAZORPAY_KEY_ID && data.RAZORPAY_KEY_SECRET),
      cloudinaryConfigured: Boolean(
        data.CLOUDINARY_CLOUD_NAME && data.CLOUDINARY_API_KEY && data.CLOUDINARY_API_SECRET
      ),
      smtpConfigured: Boolean(
        data.SMTP_HOST &&
          data.SMTP_USER &&
          (data.SMTP_PASS ||
            (data.SMTP_OAUTH_TENANT_ID &&
              data.SMTP_OAUTH_CLIENT_ID &&
              (data.SMTP_OAUTH_CLIENT_SECRET ||
                data.SMTP_OAUTH_REFRESH_TOKEN ||
                ((data.SMTP_OAUTH_PRIVATE_KEY || data.SMTP_OAUTH_PRIVATE_KEY_PATH) &&
                  data.SMTP_OAUTH_CERT_THUMBPRINT))))
      ),
      mlConfigured: Boolean(data.ML_SERVICE_URL),
      googleMapsConfigured: Boolean(data.GOOGLE_MAPS_API_KEY),
    },
  };
}

export const env = loadEnv();
