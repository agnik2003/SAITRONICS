import { z } from 'zod';
import { INDIAN_PHONE_ERROR_MESSAGE, normalizeIndianPhone } from '../utils/phone';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password cannot exceed 128 characters');

const phoneInputSchema = z
  .string()
  .trim()
  .min(7, 'Enter a valid contact number')
  .max(20, 'Phone number is too long');

const emailInputSchema = z
  .string()
  .trim()
  .email('Valid email address is required')
  .toLowerCase();

const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'OTP must be a 6-digit numeric code');

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
    email: emailInputSchema,
    phone: phoneInputSchema.optional().or(z.literal('')).transform((v) => v || undefined),
    password: passwordSchema,
  })
  .strict();

export const verifyRegistrationOtpSchema = z.object({
  verificationId: z.string().trim().min(6, 'Invalid verification session'),
  email: emailInputSchema.optional(),
  otp: otpCodeSchema,
});

export const requestLoginOtpSchema = z.object({
  email: emailInputSchema,
});

export const verifyLoginOtpSchema = z.object({
  verificationId: z.string().trim().min(6, 'Invalid verification session'),
  email: emailInputSchema.optional(),
  otp: otpCodeSchema,
});

export const resendAuthOtpSchema = z.object({
  verificationId: z.string().trim().min(6).optional(),
  email: emailInputSchema.optional(),
  purpose: z.enum(['registration', 'login']),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  password: z.string().min(1, 'Password is required').max(128),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(16, 'Invalid reset token'),
  password: passwordSchema,
});

export const userAddressSchema = z.object({
  label: z.string().trim().min(1).max(40).default('Home'),
  recipientName: z.string().trim().min(2).max(100),
  phone: phoneInputSchema,
  streetAddress: z.string().trim().min(5).max(300),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  pincode: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit PIN code'),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  isDefault: z.boolean().optional(),
});

export const updateUserAddressSchema = userAddressSchema.partial();

export const addressIdParamsSchema = z.object({
  addressId: z.string().trim().min(3).max(60),
});

export const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name cannot exceed 100 characters')
      .optional(),
    phone: z
      .string()
      .trim()
      .optional()
      .or(z.literal(''))
      .superRefine((val, ctx) => {
        if (!val) return;
        const parsed = normalizeIndianPhone(val);
        if (!parsed.valid) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: parsed.error || INDIAN_PHONE_ERROR_MESSAGE,
          });
        }
      })
      .transform((val) => {
        if (!val) return '';
        return normalizeIndianPhone(val).digits10 || val;
      }),
  })
  .strict();

export const createStaffSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  phone: z.string().trim().min(7).max(20).optional(),
  password: passwordSchema,
  role: z.enum(['manager', 'order_staff']),
});

export const updateStaffSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().min(7).max(20).optional(),
  role: z.enum(['manager', 'order_staff']).optional(),
  isActive: z.boolean().optional(),
});

export const staffIdParamsSchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid staff user ID'),
});

export const deliveryApprovalBodySchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  note: z.string().trim().max(500).optional(),
});
