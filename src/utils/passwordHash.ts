import { Profile } from '../types';

/**
 * One-way client-side cryptographic password hashing using Web Crypto PBKDF2-SHA256.
 * Used exclusively to maintain an irreversible verifier for offline/local sessions while
 * never keeping or transmitting plaintext passwords in localStorage or Profile objects.
 */
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const len = Math.floor(clean.length / 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashPasswordOneWay(plainPassword: string, saltHex?: string): Promise<string> {
  const clean = plainPassword.trim();
  const cryptoObj = typeof window !== 'undefined' ? window.crypto : globalThis.crypto;
  const subtle = cryptoObj?.subtle;

  const saltBytes = saltHex
    ? hexToBytes(saltHex)
    : cryptoObj.getRandomValues(new Uint8Array(16));
  const usedSaltHex = saltHex || bytesToHex(saltBytes);

  if (subtle) {
    const enc = new TextEncoder();
    const keyMaterial = await subtle.importKey(
      'raw',
      enc.encode(clean),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );
    const derivedBits = await subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: saltBytes.buffer as ArrayBuffer,
        iterations: 100000,
        hash: 'SHA-256',
      },
      keyMaterial,
      256
    );
    const hashHex = bytesToHex(new Uint8Array(derivedBits));
    return `pbkdf2$${usedSaltHex}$${hashHex}`;
  }

  // Fallback iterated non-reversible FNV mixing only if subtle is unavailable in insecure HTTP context
  let acc = `${usedSaltHex}:${clean}`;
  for (let round = 0; round < 512; round++) {
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < acc.length; i++) {
      h1 ^= acc.charCodeAt(i);
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= acc.charCodeAt(i) + round;
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    acc = `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}:${round}`;
  }
  return `fnv100$${usedSaltHex}$${acc.split(':')[0]}`;
}

export async function verifyPasswordOneWay(
  plainPassword: string,
  storedVerifier?: string
): Promise<boolean> {
  if (!plainPassword || !storedVerifier) return false;
  const parts = storedVerifier.split('$');
  if (parts.length !== 3) return false;
  const [scheme, saltHex] = parts;
  if (scheme === 'pbkdf2' || scheme === 'fnv100') {
    const computed = await hashPasswordOneWay(plainPassword, saltHex);
    return constantTimeEqual(computed, storedVerifier);
  }
  return false;
}

export function sanitizeCustomerProfile<T extends Partial<Profile> | null | undefined>(profile: T): T {
  if (!profile || typeof profile !== 'object') return profile;
  const copy = { ...profile } as Record<string, any>;
  delete copy.password;
  delete copy.password_hash;
  delete copy.password_verifier;
  return copy as T;
}
