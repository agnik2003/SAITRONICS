import { ApiClientError, apiRequest } from '@/lib/api';
import { Order } from '@/types';

const DEFINITIVE_REJECTION_CODES = new Set<string>([
  'INVALID_PAYMENT_SIGNATURE',
  'RAZORPAY_ORDER_MISMATCH',
  'PAYMENT_AMOUNT_MISMATCH',
  'PAYMENT_CURRENCY_MISMATCH',
  'PAYMENT_NOT_CAPTURED',
  'PAYMENT_RESERVATION_EXPIRED',
  'ORDER_ALREADY_CANCELLED',
  'BAD_REQUEST',
]);

export type VerificationOutcome =
  | { status: 'paid'; order: Order }
  | { status: 'failed'; order?: Order; message: string; expired?: boolean }
  | { status: 'timeout'; order?: Order }
  | { status: 'network_error'; order?: Order; message: string }
  | { status: 'duplicate'; order?: Order; message: string };

export interface ConfirmPaymentOptions {
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  method?: 'upi' | 'card' | 'netbanking' | 'wallet';
  verifyFn: (payload: {
    orderId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
    method?: 'upi' | 'card' | 'netbanking' | 'wallet';
  }) => Promise<{ order: Order; alreadyProcessed: boolean }>;
  onSlow?: () => void;
  slowAfterMs?: number;
  maxDurationMs?: number;
  pollIntervalMs?: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function evaluateOrderStatus(order: Order): VerificationOutcome | null {
  if (order.paymentStatus === 'paid') {
    return { status: 'paid', order };
  }
  if (order.paymentStatus === 'refunded') {
    return {
      status: 'failed',
      order,
      expired: true,
      message:
        'Your payment was received after the 15-minute stock hold expired and has been queued for automatic refund.',
    };
  }
  if (
    order.paymentStatus === 'failed' ||
    order.status === 'cancelled' ||
    order.status === 'delivery_rejected'
  ) {
    return {
      status: 'failed',
      order,
      message:
        order.cancellationReason ||
        'Payment could not be completed. No duplicate charge has been created.',
    };
  }
  return null;
}

/**
 * Polls GET /orders/:id until payment reaches a terminal state or maxDurationMs elapses.
 */
export async function pollOrderPaymentStatus(
  orderId: string,
  options: {
    onSlow?: () => void;
    slowAfterMs?: number;
    maxDurationMs?: number;
    pollIntervalMs?: number;
  } = {}
): Promise<VerificationOutcome> {
  const slowAfterMs = options.slowAfterMs ?? 8000;
  const maxDurationMs = options.maxDurationMs ?? 60000;
  const pollIntervalMs = options.pollIntervalMs ?? 2500;
  const startedAt = Date.now();
  let slowFired = false;
  let lastOrder: Order | undefined;
  let consecutiveNetworkErrors = 0;

  while (Date.now() - startedAt < maxDurationMs) {
    if (!slowFired && Date.now() - startedAt >= slowAfterMs) {
      slowFired = true;
      options.onSlow?.();
    }

    try {
      const { data } = await apiRequest<{ order: Order }>(
        `/orders/${encodeURIComponent(orderId)}`
      );
      consecutiveNetworkErrors = 0;
      lastOrder = data.order;
      const terminal = evaluateOrderStatus(data.order);
      if (terminal) return terminal;
    } catch (err) {
      consecutiveNetworkErrors += 1;
      if (err instanceof ApiClientError && (err.status === 401 || err.status === 403 || err.status === 404)) {
        return {
          status: 'network_error',
          order: lastOrder,
          message: err.message || 'Unable to retrieve your order status right now.',
        };
      }
      if (consecutiveNetworkErrors >= 5 && Date.now() - startedAt >= 15000) {
        return {
          status: 'network_error',
          order: lastOrder,
          message:
            'We lost connection while checking your payment status. Please check your internet connection and verify again.',
        };
      }
    }

    const remaining = maxDurationMs - (Date.now() - startedAt);
    if (remaining <= 0) break;
    await sleep(Math.min(pollIntervalMs, remaining));
  }

  return { status: 'timeout', order: lastOrder };
}

/**
 * Verifies a Razorpay payment with the backend and falls back to polling GET /orders/:id
 * if the response is slow or interrupted (for example, when a webhook arrives concurrently).
 */
export async function confirmRazorpayPaymentWithPolling(
  options: ConfirmPaymentOptions
): Promise<VerificationOutcome> {
  const slowAfterMs = options.slowAfterMs ?? 8000;
  const maxDurationMs = options.maxDurationMs ?? 60000;
  const startedAt = Date.now();
  let slowFired = false;

  const slowTimer = setTimeout(() => {
    if (!slowFired) {
      slowFired = true;
      options.onSlow?.();
    }
  }, slowAfterMs);

  try {
    const verified = await options.verifyFn({
      orderId: options.orderId,
      razorpayOrderId: options.razorpayOrderId,
      razorpayPaymentId: options.razorpayPaymentId,
      razorpaySignature: options.razorpaySignature,
      method: options.method,
    });

    const terminal = evaluateOrderStatus(verified.order);
    if (terminal) return terminal;

    if (verified.alreadyProcessed) {
      return {
        status: 'duplicate',
        order: verified.order,
        message: 'This payment was already submitted and is being finalized.',
      };
    }

    // Backend accepted verification call but status not yet terminal — poll until settled
    const elapsed = Date.now() - startedAt;
    return await pollOrderPaymentStatus(options.orderId, {
      onSlow: slowFired ? undefined : options.onSlow,
      slowAfterMs: Math.max(0, slowAfterMs - elapsed),
      maxDurationMs: Math.max(5000, maxDurationMs - elapsed),
      pollIntervalMs: options.pollIntervalMs,
    });
  } catch (err) {
    if (err instanceof ApiClientError) {
      if (err.code === 'ORDER_ALREADY_PAID') {
        return await pollOrderPaymentStatus(options.orderId, {
          maxDurationMs: 10000,
          pollIntervalMs: 1500,
        });
      }
      if (DEFINITIVE_REJECTION_CODES.has(err.code) || err.status === 400) {
        return {
          status: 'failed',
          expired: err.code === 'PAYMENT_RESERVATION_EXPIRED',
          message: err.message || 'Payment verification failed.',
        };
      }
    }

    // Transient server error or network drop: poll order status in case webhook succeeded
    const elapsed = Date.now() - startedAt;
    const polled = await pollOrderPaymentStatus(options.orderId, {
      onSlow: slowFired ? undefined : options.onSlow,
      slowAfterMs: Math.max(0, slowAfterMs - elapsed),
      maxDurationMs: Math.max(10000, maxDurationMs - elapsed),
      pollIntervalMs: options.pollIntervalMs,
    });
    if (polled.status === 'timeout') {
      return {
        status: 'network_error',
        order: polled.order,
        message:
          'We could not finish confirming your payment due to a connection delay. Please check your order status before paying again.',
      };
    }
    return polled;
  } finally {
    clearTimeout(slowTimer);
  }
}
