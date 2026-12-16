import { IProduct, Product } from '../models/Product';
import { getStoreSettings } from './cms.service';
import { requireValidCoupon, validateCouponForSubtotal } from './coupon.service';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/appError';

export interface QuoteItemInput {
  productId: string;
  variantId?: string;
  selectedColor?: string;
  selectedStorage?: string;
  quantity: number;
}

export interface PricedLineItem {
  productId: string;
  slug: string;
  name: string;
  brand: string;
  sku?: string;
  image?: string;
  variantId?: string;
  selectedColor?: string;
  selectedStorage?: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  availableStock: number;
}

export interface ServerQuoteResult {
  items: PricedLineItem[];
  subtotal: number;
  discount: number;
  couponCode?: string;
  couponMessage?: string;
  couponError?: string;
  taxableAmount: number;
  gstAmount: number;
  gstRatePercent: number;
  gstInclusive: boolean;
  shipping: number;
  grandTotal: number;
}

function resolveProductVariant(
  product: IProduct,
  input: QuoteItemInput
): {
  variantId?: string;
  selectedStorage?: string;
  unitPrice: number;
  availableStock: number;
  sku?: string;
} {
  const variants = product.variants || [];
  if (variants.length > 0 && (input.variantId || input.selectedStorage)) {
    const matched = variants.find(
      (v) =>
        (input.variantId && v.id === input.variantId) ||
        (input.selectedStorage &&
          (v.storage === input.selectedStorage || v.name === input.selectedStorage))
    );
    if (!matched && input.variantId) {
      throw new BadRequestError(
        `Requested variant not found for ${product.name}`,
        undefined,
        'VARIANT_NOT_FOUND'
      );
    }
    if (matched) {
      return {
        variantId: matched.id,
        selectedStorage: input.selectedStorage || matched.storage || matched.name,
        unitPrice: matched.price,
        availableStock: matched.stockCount,
        sku: matched.sku,
      };
    }
  }

  return {
    variantId: variants[0]?.id,
    selectedStorage: input.selectedStorage || product.storageVariants?.[0],
    unitPrice: variants[0]?.price ?? product.price,
    availableStock: variants.length > 0 ? variants[0].stockCount : product.stockCount,
    sku: variants[0]?.sku,
  };
}

/**
 * Computes authoritative item prices, discounts, shipping, and GST strictly on the server.
 */
export async function calculateOrderQuote(params: {
  items: QuoteItemInput[];
  couponCode?: string;
  fulfillmentType?: 'delivery' | 'pickup';
  strictCoupon?: boolean;
}): Promise<ServerQuoteResult> {
  if (!params.items || params.items.length === 0) {
    throw new BadRequestError('Cart cannot be empty', undefined, 'EMPTY_CART');
  }

  const productIds = Array.from(new Set(params.items.map((i) => i.productId)));
  const productDocs = await Product.find({ _id: { $in: productIds }, status: 'published' });
  const productMap = new Map(productDocs.map((p) => [p._id.toString(), p]));

  const pricedItems: PricedLineItem[] = [];
  let subtotal = 0;

  for (const reqItem of params.items) {
    const qty = Math.floor(Number(reqItem.quantity));
    if (!Number.isFinite(qty) || qty < 1) {
      throw new BadRequestError('Item quantity must be at least 1');
    }

    const product = productMap.get(reqItem.productId);
    if (!product) {
      throw new NotFoundError(`Product ${reqItem.productId} is no longer available`);
    }

    const resolved = resolveProductVariant(product, reqItem);
    if (!product.inStock || resolved.availableStock < qty) {
      throw new ConflictError(
        `Insufficient stock for ${product.name}: only ${resolved.availableStock} left`,
        'INSUFFICIENT_STOCK'
      );
    }

    const lineTotal = resolved.unitPrice * qty;
    subtotal += lineTotal;

    pricedItems.push({
      productId: product._id.toString(),
      slug: product.slug,
      name: product.name,
      brand: product.brand,
      sku: resolved.sku,
      image: product.images?.[0]?.url,
      variantId: resolved.variantId,
      selectedColor: reqItem.selectedColor,
      selectedStorage: resolved.selectedStorage,
      unitPrice: resolved.unitPrice,
      quantity: qty,
      lineTotal,
      availableStock: resolved.availableStock,
    });
  }

  let discount = 0;
  let couponCode: string | undefined;
  let couponMessage: string | undefined;
  let couponError: string | undefined;

  if (params.couponCode && params.couponCode.trim()) {
    if (params.strictCoupon) {
      const valid = await requireValidCoupon(params.couponCode, subtotal);
      discount = valid.discountAmount;
      couponCode = valid.coupon!.code;
      couponMessage = valid.message;
    } else {
      const check = await validateCouponForSubtotal(params.couponCode, subtotal);
      if (check.valid && check.coupon) {
        discount = check.discountAmount;
        couponCode = check.coupon.code;
        couponMessage = check.message;
      } else {
        couponError = check.message;
      }
    }
  }

  const netSubtotal = Math.max(0, subtotal - discount);
  const fulfillmentType = params.fulfillmentType || 'delivery';
  const shipping = fulfillmentType === 'pickup' ? 0 : netSubtotal >= 999 ? 0 : 99;

  const settings = await getStoreSettings();
  const gstConfig = settings.gst || { enabled: true, ratePercent: 18, priceInclusive: true };

  let taxableAmount = netSubtotal;
  let gstAmount = 0;

  if (gstConfig.enabled && gstConfig.ratePercent > 0) {
    if (gstConfig.priceInclusive) {
      taxableAmount = Math.round(netSubtotal / (1 + gstConfig.ratePercent / 100));
      gstAmount = netSubtotal - taxableAmount;
    } else {
      taxableAmount = netSubtotal;
      gstAmount = Math.round((netSubtotal * gstConfig.ratePercent) / 100);
    }
  }

  const extraTax = gstConfig.enabled && !gstConfig.priceInclusive ? gstAmount : 0;
  const grandTotal = Math.max(0, netSubtotal + extraTax + shipping);

  return {
    items: pricedItems,
    subtotal,
    discount,
    couponCode,
    couponMessage,
    couponError,
    taxableAmount,
    gstAmount,
    gstRatePercent: gstConfig.enabled ? gstConfig.ratePercent : 0,
    gstInclusive: gstConfig.priceInclusive,
    shipping,
    grandTotal,
  };
}
