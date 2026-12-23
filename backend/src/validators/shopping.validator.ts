import { z } from 'zod';

const objectIdString = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid resource ID');

export const quoteItemSchema = z.object({
  productId: objectIdString,
  variantId: z.string().trim().optional(),
  selectedColor: z.string().trim().optional(),
  selectedStorage: z.string().trim().optional(),
  quantity: z.number().int().min(1).max(20),
});

export const cartQuoteSchema = z.object({
  items: z.array(quoteItemSchema).min(1),
  couponCode: z.string().trim().optional(),
  fulfillmentType: z.enum(['delivery', 'pickup']).default('delivery'),
});

export const syncCartSchema = z.object({
  items: z.array(quoteItemSchema),
});

export const wishlistToggleSchema = z.object({
  productId: objectIdString,
});

export const deliveryCheckSchema = z.object({
  address: z.string().trim().optional(),
  city: z.string().trim().optional(),
  state: z.string().trim().optional(),
  pincode: z.string().trim().optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

export const validateCouponSchema = z.object({
  code: z.string().trim().min(1),
  subtotal: z.number().min(0),
});

const isoDateString = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

const couponFieldsSchema = z.object({
  code: z.string().trim().min(2).max(40).toUpperCase(),
  type: z.enum(['percentage', 'flat']),
  value: z.number().min(1),
  minOrder: z.number().min(0).default(0),
  maxDiscount: z.number().min(0).optional(),
  startDate: isoDateString,
  endDate: isoDateString,
  usageLimit: z.number().int().min(1).default(100),
  isActive: z.boolean().default(true),
  description: z.string().trim().max(300).optional(),
});

export const createCouponSchema = couponFieldsSchema
  .refine((d) => d.type !== 'percentage' || d.value <= 100, {
    message: 'Percentage discount cannot exceed 100%',
    path: ['value'],
  })
  .refine((d) => d.startDate <= d.endDate, {
    message: 'End date must be on or after start date',
    path: ['endDate'],
  });

export const updateCouponSchema = couponFieldsSchema
  .partial()
  .refine((d) => d.type !== 'percentage' || d.value === undefined || d.value <= 100, {
    message: 'Percentage discount cannot exceed 100%',
    path: ['value'],
  })
  .refine((d) => !d.startDate || !d.endDate || d.startDate <= d.endDate, {
    message: 'End date must be on or after start date',
    path: ['endDate'],
  });

export const requestOrderConfirmationSchema = z.object({
  customerName: z.string().trim().min(2).max(120).optional(),
  customerEmail: z.string().trim().email().optional(),
  customerPhone: z.string().trim().min(7).max(20).optional(),
  fulfillmentType: z.enum(['delivery', 'pickup']).default('delivery'),
  shippingAddress: z.string().trim().min(3).max(400),
  city: z.string().trim().optional(),
  state: z.string().trim().optional(),
  pincode: z.string().trim().optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  requestDeliveryApproval: z.boolean().optional(),
  paymentMethod: z.enum(['online', 'cod', 'pay_at_store', 'upi', 'card', 'netbanking', 'wallet']),
  couponCode: z.string().trim().optional(),
  items: z.array(quoteItemSchema).min(1),
});

export const confirmOrderOtpSchema = z.object({
  confirmationId: z.string().trim().min(6, 'Valid order confirmation session is required'),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit numeric code'),
});

export const resendOrderOtpSchema = z.object({
  confirmationId: z.string().trim().min(6, 'Valid order confirmation session is required'),
});

export const createOrderSchema = confirmOrderOtpSchema;

export const trackGuestOrderQuerySchema = z.object({
  orderNumber: z.string().trim().min(3),
  token: z.string().trim().min(8),
});

export const orderIdParamsSchema = z.object({
  id: objectIdString,
});

export const cancelOrderSchema = z.object({
  reason: z.string().trim().max(300).optional(),
  guestToken: z.string().trim().optional(),
});

export const returnOrderSchema = z.object({
  reason: z.string().trim().min(5).max(500),
  guestToken: z.string().trim().optional(),
});

export const adminUpdateOrderStatusSchema = z.object({
  status: z.enum([
    'pending_payment',
    'ready_for_pickup',
    'placed',
    'processing',
    'shipped',
    'delivered',
    'cancelled',
    'return_requested',
    'returned',
    'refunded',
  ]),
  note: z.string().trim().max(500).optional(),
  cancellationReason: z.string().trim().max(500).optional(),
});

export const adminOrdersQuerySchema = z.object({
  status: z.string().trim().max(40).optional(),
  search: z.string().trim().max(100).optional(),
});

export const adminCustomersQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
});

export const adminCustomerIdParamsSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^(?:[a-f\d]{24}|guest_[A-Za-z0-9_-]{3,200})$/i, 'Invalid customer identifier'),
});

export const adminUpdateOrderMetaSchema = z.object({
  courierName: z.string().trim().max(120).optional(),
  trackingNumber: z.string().trim().max(120).optional(),
  internalNotes: z.string().trim().max(1000).optional(),
  markRead: z.boolean().optional(),
});
