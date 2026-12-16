import { z } from 'zod';

const objectIdString = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid resource ID');

export const createRazorpayOrderSchema = z.object({
  orderId: objectIdString,
  guestToken: z.string().trim().optional(),
});

export const verifyRazorpayPaymentSchema = z.object({
  orderId: objectIdString,
  razorpayOrderId: z.string().trim().min(4),
  razorpayPaymentId: z.string().trim().min(4),
  razorpaySignature: z.string().trim().min(10),
  method: z.enum(['upi', 'card', 'netbanking', 'wallet']).optional(),
  guestToken: z.string().trim().optional(),
});

export const failPaymentSchema = z.object({
  orderId: objectIdString,
  reason: z.string().trim().max(300).optional(),
  guestToken: z.string().trim().optional(),
});

export const mockCompletePaymentSchema = z.object({
  orderId: objectIdString,
  method: z.enum(['upi', 'card', 'netbanking', 'wallet']).default('upi'),
  guestToken: z.string().trim().optional(),
});
