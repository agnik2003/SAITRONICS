import { z } from 'zod';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password cannot exceed 128 characters');

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
    email: z.string().trim().email('Valid email address is required').toLowerCase(),
    phone: z
      .string()
      .trim()
      .min(7, 'Valid phone number is required')
      .max(20)
      .optional(),
    password: passwordSchema,
  })
  .strict();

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
