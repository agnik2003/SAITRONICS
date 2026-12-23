export interface IndianPhoneParseResult {
  valid: boolean;
  digits10?: string;
  e164India?: string;
  error?: string;
}

export const INDIAN_PHONE_ERROR_MESSAGE =
  'Enter a valid 10-digit Indian mobile number starting with 6–9 (required for Razorpay checkout).';

/**
 * Normalizes Indian mobile numbers cleanly (`9831250575`, `+919831250575`, `09831250575`)
 * and rejects international / 11-digit formats such as `12365477896`.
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

export function formatPhoneForRazorpay(raw?: string | null): string | undefined {
  const parsed = normalizeIndianPhone(raw);
  return parsed.valid ? parsed.e164India : undefined;
}
