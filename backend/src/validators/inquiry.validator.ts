import { z } from 'zod';
import { INDIAN_PHONE_ERROR_MESSAGE, normalizeIndianPhone } from '../utils/phone';

export const INQUIRY_TYPES = [
  'general_message',
  'product_inquiry',
  'demo_request',
  'stock_reservation',
  'other',
] as const;

export const INQUIRY_STATUSES = ['new', 'in_progress', 'resolved', 'closed'] as const;

export const INQUIRY_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;

const objectIdRegex = /^[a-fA-F0-9]{24}$/;

export const createInquirySchema = z
  .object({
    type: z.enum(INQUIRY_TYPES).default('general_message'),
    name: z.string().trim().min(2, 'Please enter your full name (at least 2 characters)').max(120, 'Name must be 120 characters or fewer'),
    email: z.string().trim().email('Please enter a valid email address').max(180, 'Email must be 180 characters or fewer').transform((v) => v.toLowerCase()),
    phone: z
      .string()
      .trim()
      .min(10, INDIAN_PHONE_ERROR_MESSAGE)
      .max(20, INDIAN_PHONE_ERROR_MESSAGE)
      .superRefine((val, ctx) => {
        const parsed = normalizeIndianPhone(val);
        if (!parsed.valid) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: INDIAN_PHONE_ERROR_MESSAGE,
          });
        }
      })
      .transform((val) => normalizeIndianPhone(val).digits10 || val),
    message: z
      .string()
      .trim()
      .min(10, 'Please enter a message of at least 10 characters')
      .max(3000, 'Message must be 3000 characters or fewer'),
    productId: z
      .string()
      .trim()
      .regex(objectIdRegex, 'Invalid product reference')
      .optional()
      .or(z.literal('')),
    productSlug: z.string().trim().max(200).optional().or(z.literal('')),
    preferredDemoDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Preferred demo date must be YYYY-MM-DD')
      .optional()
      .or(z.literal('')),
    preferredDemoTime: z.string().trim().max(40).optional().or(z.literal('')),
    reservationQuantity: z.coerce
      .number()
      .int('Quantity must be a whole number')
      .min(1, 'Reservation quantity must be at least 1')
      .max(100, 'Maximum reservation quantity per inquiry is 100')
      .optional(),
    sourcePage: z.string().trim().max(200).optional().or(z.literal('')),
    // Honeypot field — must stay empty for legitimate users
    website: z.string().max(200).optional().default(''),
    metadata: z.record(z.union([z.string().max(200), z.number(), z.boolean()])).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'stock_reservation' && !data.reservationQuantity) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reservationQuantity'],
        message: 'Please specify the quantity you wish to reserve',
      });
    }
  });

export const inquiryIdParamsSchema = z.object({
  id: z.string().trim().regex(objectIdRegex, 'Invalid inquiry ID'),
});

export const adminInquiriesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  type: z.enum([...INQUIRY_TYPES, 'all'] as const).optional().default('all'),
  status: z.enum([...INQUIRY_STATUSES, 'all'] as const).optional().default('all'),
  priority: z.enum([...INQUIRY_PRIORITIES, 'all'] as const).optional().default('all'),
  product: z.string().trim().max(200).optional(),
  dateFrom: z.string().trim().max(30).optional(),
  dateTo: z.string().trim().max(30).optional(),
  sortBy: z.enum(['createdAt', 'updatedAt', 'status', 'priority', 'referenceNumber']).optional().default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
  includeArchived: z
    .string()
    .optional()
    .transform((val) => val === 'true'),
});

export const updateInquirySchema = z
  .object({
    status: z.enum(INQUIRY_STATUSES).optional(),
    priority: z.enum(INQUIRY_PRIORITIES).optional(),
    assignedTo: z
      .string()
      .trim()
      .regex(objectIdRegex, 'Invalid staff ID')
      .nullable()
      .optional()
      .or(z.literal('')),
    isRead: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.status !== undefined ||
      data.priority !== undefined ||
      data.assignedTo !== undefined ||
      data.isRead !== undefined,
    { message: 'Provide at least one field to update' }
  );

export const addInquiryNoteSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Note cannot be empty')
    .max(2000, 'Note must be 2000 characters or fewer'),
});
