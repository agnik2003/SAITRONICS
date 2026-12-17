import { BadRequestError } from './appError';

/**
 * Normalizes a phone number to E.164 format (defaults 10-digit / 0-prefixed Indian numbers to +91).
 */
export function normalizePhoneNumber(raw: string): string {
  const cleaned = raw.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) {
    throw new BadRequestError('Phone number is required', undefined, 'INVALID_PHONE');
  }

  let normalized = cleaned;
  if (normalized.startsWith('00')) {
    normalized = `+${normalized.slice(2)}`;
  }

  if (normalized.startsWith('+')) {
    if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
      throw new BadRequestError(
        'Enter a valid international phone number (e.g. +919831250575)',
        undefined,
        'INVALID_PHONE'
      );
    }
    return normalized;
  }

  const digits = normalized.replace(/\D/g, '');
  if (/^0[6-9]\d{9}$/.test(digits)) {
    return `+91${digits.slice(1)}`;
  }
  if (/^[6-9]\d{9}$/.test(digits)) {
    return `+91${digits}`;
  }
  if (/^91[6-9]\d{9}$/.test(digits)) {
    return `+${digits}`;
  }
  if (/^\d{10,15}$/.test(digits)) {
    return `+${digits}`;
  }

  throw new BadRequestError(
    'Enter a valid 10-digit mobile number or E.164 format (+91...)',
    undefined,
    'INVALID_PHONE'
  );
}

/**
 * Safely masks a phone number for UI and non-secret logs (e.g. +91******0575).
 */
export function maskPhoneNumber(phone: string): string {
  const clean = phone.trim();
  if (clean.length <= 4) return '****';
  const last4 = clean.slice(-4);
  const prefix = clean.startsWith('+') ? clean.slice(0, 3) : '';
  const starsCount = Math.max(4, clean.length - prefix.length - 4);
  return `${prefix}${'*'.repeat(starsCount)}${last4}`;
}
