/**
 * Normalizes and masks email addresses for safe API responses and audit logs.
 */
export function normalizeEmailAddress(raw: string): string {
  return raw.trim().toLowerCase();
}

export function maskEmailAddress(raw: string): string {
  const clean = normalizeEmailAddress(raw);
  const atIndex = clean.indexOf('@');
  if (atIndex <= 0) return '***';
  const local = clean.slice(0, atIndex);
  const domain = clean.slice(atIndex + 1);
  if (local.length <= 2) {
    return `${local.charAt(0)}***@${domain}`;
  }
  return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
}
