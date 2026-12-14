import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export function generateOpaqueSecret(byteLength = 32): string {
  return randomBytes(byteLength).toString('base64url');
}

export function hashSha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}
