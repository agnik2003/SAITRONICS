export interface IndianPhoneParseResult {
  valid: boolean;
  digits10?: string;
  e164India?: string;
  error?: string;
}

export const INDIAN_PHONE_ERROR_MESSAGE =
  'Enter a valid 10-digit Indian mobile number starting with 6–9 (required for Razorpay checkout).';

/**
 * Parses and normalizes an Indian mobile number (accepts 10 digits, leading 0, or +91/91 prefix).
 * Rejects 11-digit or international prefixes (e.g., 12365477896) so payment gateways never treat them as +1 numbers.
 */
export function normalizeIndianPhone(raw?: string | null): IndianPhoneParseResult {
  const cleaned = (raw || '').replace(/[\s().-]+/g, '').trim();
  if (!cleaned) {
    return { valid: false, error: INDIAN_PHONE_ERROR_MESSAGE };
  }

  let digits = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
  if (!/^\d+$/.test(digits)) {
    return { valid: false, error: INDIAN_PHONE_ERROR_MESSAGE };
  }

  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  if (!/^[6-9]\d{9}$/.test(digits)) {
    return { valid: false, error: INDIAN_PHONE_ERROR_MESSAGE };
  }

  return {
    valid: true,
    digits10: digits,
    e164India: `+91${digits}`,
  };
}
