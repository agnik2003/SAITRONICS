import { Order } from '@/types';

const METHOD_LABELS: Record<string, string> = {
  online: 'Online (Razorpay)',
  upi: 'UPI',
  card: 'Card',
  netbanking: 'Net Banking',
  wallet: 'Wallet',
  cod: 'Cash on Delivery',
  pay_at_store: 'Pay at Store',
};

/**
 * Formats order payment method with backward compatibility for legacy orders
 * and displays the trusted Razorpay instrument detail when available.
 */
export function formatPaymentMethodLabel(
  paymentMethod?: Order['paymentMethod'] | string,
  paymentMethodDetail?: string
): string {
  const base = (paymentMethod || '').toLowerCase();
  const detail = (paymentMethodDetail || '').trim().toLowerCase();

  if (base === 'online') {
    if (detail && METHOD_LABELS[detail]) {
      return `Online (${METHOD_LABELS[detail]})`;
    }
    if (detail) {
      return `Online (${detail.toUpperCase()})`;
    }
    return 'Online (Razorpay)';
  }

  return METHOD_LABELS[base] || base.replace(/_/g, ' ').toUpperCase() || 'Unknown';
}
