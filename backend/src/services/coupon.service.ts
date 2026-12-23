import { Coupon, ICoupon } from '../models/Coupon';
import { broadcastRealtimeEvent } from '../realtime/wsServer';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/appError';

export function toCouponDto(doc: ICoupon) {
  return {
    id: doc._id.toString(),
    code: doc.code,
    type: doc.type,
    value: doc.value,
    minOrder: doc.minOrder,
    maxDiscount: doc.maxDiscount,
    startDate: doc.startDate,
    endDate: doc.endDate,
    usageLimit: doc.usageLimit,
    usageCount: doc.usageCount,
    isActive: doc.isActive,
    description: doc.description,
  };
}

export async function listCoupons() {
  const docs = await Coupon.find().sort({ createdAt: -1 });
  return docs.map(toCouponDto);
}

export async function createCoupon(input: Record<string, unknown>) {
  const code = String(input.code).trim().toUpperCase();
  const exists = await Coupon.findOne({ code });
  if (exists) {
    throw new ConflictError(`Coupon "${code}" already exists`, 'DUPLICATE_COUPON');
  }
  const created = await Coupon.create({ ...input, code });
  broadcastRealtimeEvent({ domain: 'coupons', action: 'created', scope: 'admin', entityId: created._id.toString() });
  return toCouponDto(created);
}

export async function updateCoupon(id: string, updates: Record<string, unknown>) {
  const nextUpdates = { ...updates };
  if (nextUpdates.code) {
    nextUpdates.code = String(nextUpdates.code).trim().toUpperCase();
  }
  const updated = await Coupon.findByIdAndUpdate(id, nextUpdates, {
    new: true,
    runValidators: true,
  });
  if (!updated) {
    throw new NotFoundError('Coupon not found');
  }
  broadcastRealtimeEvent({ domain: 'coupons', action: 'updated', scope: 'admin', entityId: updated._id.toString() });
  return toCouponDto(updated);
}

export async function deleteCoupon(id: string): Promise<void> {
  const deleted = await Coupon.findByIdAndDelete(id);
  if (!deleted) {
    throw new NotFoundError('Coupon not found');
  }
  broadcastRealtimeEvent({ domain: 'coupons', action: 'deleted', scope: 'admin', entityId: id });
}

export interface CouponValidationOutcome {
  valid: boolean;
  discountAmount: number;
  coupon?: ReturnType<typeof toCouponDto>;
  message: string;
}

/**
 * Validates a promotional coupon strictly on the server against active status,
 * date window, usage limit, minimum order, and max discount cap.
 */
export async function validateCouponForSubtotal(
  rawCode: string,
  subtotal: number
): Promise<CouponValidationOutcome> {
  const normalized = rawCode.trim().toUpperCase();
  if (!normalized) {
    return { valid: false, discountAmount: 0, message: 'Please enter a coupon code' };
  }

  const coupon = await Coupon.findOne({ code: normalized });
  if (!coupon) {
    return { valid: false, discountAmount: 0, message: `Coupon "${normalized}" does not exist` };
  }

  if (!coupon.isActive) {
    return {
      valid: false,
      discountAmount: 0,
      message: `Coupon "${normalized}" is currently disabled`,
    };
  }

  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  if (coupon.startDate && today < coupon.startDate) {
    return {
      valid: false,
      discountAmount: 0,
      message: `Promotion starts on ${coupon.startDate}`,
    };
  }

  if (coupon.endDate && today > coupon.endDate) {
    return {
      valid: false,
      discountAmount: 0,
      message: `Coupon "${normalized}" expired on ${coupon.endDate}`,
    };
  }

  if (coupon.usageCount >= coupon.usageLimit) {
    return {
      valid: false,
      discountAmount: 0,
      message: `Coupon "${normalized}" has reached its maximum usage limit`,
    };
  }

  if (subtotal < coupon.minOrder) {
    return {
      valid: false,
      discountAmount: 0,
      message: `Minimum order amount for ${normalized} is ₹${coupon.minOrder.toLocaleString('en-IN')}`,
    };
  }

  let discountAmount = 0;
  if (coupon.type === 'percentage') {
    discountAmount = Math.round((subtotal * coupon.value) / 100);
    if (coupon.maxDiscount && coupon.maxDiscount > 0) {
      discountAmount = Math.min(discountAmount, coupon.maxDiscount);
    }
  } else {
    discountAmount = coupon.value;
  }

  discountAmount = Math.max(0, Math.min(discountAmount, subtotal));

  return {
    valid: true,
    discountAmount,
    coupon: toCouponDto(coupon),
    message: `Applied ${normalized}: saved ₹${discountAmount.toLocaleString('en-IN')}`,
  };
}

/**
 * Throws a BadRequestError if coupon code validation fails during checkout.
 */
export async function requireValidCoupon(rawCode: string, subtotal: number) {
  const result = await validateCouponForSubtotal(rawCode, subtotal);
  if (!result.valid || !result.coupon) {
    throw new BadRequestError(result.message, undefined, 'INVALID_COUPON');
  }
  return result;
}
