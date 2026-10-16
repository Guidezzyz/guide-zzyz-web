import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';

const verificationSecret =
  process.env.VERIFICATION_SECRET ??
  process.env.JWT_SECRET ??
  'guide-zzyz-dev-verification-secret-change-in-prod';

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function normalizeDirectorName(value: string): string {
  return value.normalize('NFKC').replace(/\s+/gu, '').toLowerCase();
}

function hmac(value: string): string {
  return createHmac('sha256', verificationSecret).update(value).digest('hex');
}

export function hashDirectorName(value: string): string {
  return hmac(`director:${normalizeDirectorName(value)}`);
}

export function hashEmailCode(email: string, purpose: string, code: string): string {
  return hmac(`email-code:${normalizeEmail(email)}:${purpose}:${code}`);
}

export function createEmailCode(): string {
  const value = randomBytes(4).readUInt32BE(0) % 1_000_000;
  return value.toString().padStart(6, '0');
}

export function createRegistrationTicket(): string {
  return randomBytes(32).toString('base64url');
}

export function hashRegistrationTicket(ticket: string): string {
  return createHash('sha256').update(ticket).digest('hex');
}

export function safeEqualHex(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  return timingSafeEqual(Buffer.from(left, 'hex'), Buffer.from(right, 'hex'));
}
