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
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().default('Saitronics <no-reply@saitronics.com>'),

  ML_SERVICE_URL: z.string().optional().default(''),
  ML_SERVICE_API_KEY: z.string().optional().default(''),

  GOOGLE_MAPS_API_KEY: z.string().optional().default(''),

  SUPER_ADMIN_EMAIL: z.string().email().optional().or(z.literal('')).default(''),
  SUPER_ADMIN_PASSWORD: z.string().optional().default(''),
});

export type EnvConfig = z.infer<typeof envSchema> & {
  corsOrigins: string[];
  integrations: {
    razorpayConfigured: boolean;
    cloudinaryConfigured: boolean;
    smtpConfigured: boolean;
    mlConfigured: boolean;
    googleMapsConfigured: boolean;
  };
};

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
    corsOrigins,
    integrations: {
      razorpayConfigured: Boolean(data.RAZORPAY_KEY_ID && data.RAZORPAY_KEY_SECRET),
      cloudinaryConfigured: Boolean(
        data.CLOUDINARY_CLOUD_NAME && data.CLOUDINARY_API_KEY && data.CLOUDINARY_API_SECRET
      ),
      smtpConfigured: Boolean(data.SMTP_HOST && data.SMTP_USER && data.SMTP_PASS),
      mlConfigured: Boolean(data.ML_SERVICE_URL),
      googleMapsConfigured: Boolean(data.GOOGLE_MAPS_API_KEY),
    },
  };
}

export const env = loadEnv();
