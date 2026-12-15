import { Inject, Injectable, Optional } from '@nestjs/common';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

export const PASSWORD_HASHER_OPTIONS = 'PASSWORD_HASHER_OPTIONS';

export interface PasswordHasherOptions {
  N?: number;
  r?: number;
  p?: number;
  keylen?: number;
}

const DEFAULT_SCRYPT_N = 131072;
const DEFAULT_SCRYPT_R = 8;
const DEFAULT_SCRYPT_P = 1;
const DEFAULT_KEYLEN = 64;
const SALT_BYTES = 16;
const MAX_MEM = 256 * 1024 * 1024;
const MAX_SCRYPT_N = 131072;

function deriveKey(
  password: string,
  salt: Buffer,
  keylen: number,
  options: { N: number; r: number; p: number; maxmem: number },
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keylen, options, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(derivedKey);
    });
  });
}

@Injectable()
export class PasswordHasherService {
  private readonly costN: number;
  private readonly costR: number;
  private readonly costP: number;
  private readonly keylen: number;
  private dummyHashPromise: Promise<string> | null = null;

  constructor(
    @Optional()
    @Inject(PASSWORD_HASHER_OPTIONS)
    options?: PasswordHasherOptions,
  ) {
    this.costN = options?.N ?? DEFAULT_SCRYPT_N;
    this.costR = options?.r ?? DEFAULT_SCRYPT_R;
    this.costP = options?.p ?? DEFAULT_SCRYPT_P;
    this.keylen = options?.keylen ?? DEFAULT_KEYLEN;
  }

  async hash(password: string): Promise<string> {
    const salt = randomBytes(SALT_BYTES);
    const derived = await deriveKey(password, salt, this.keylen, {
      N: this.costN,
      r: this.costR,
      p: this.costP,
      maxmem: MAX_MEM,
    });
    return [
      'scrypt',
      String(this.costN),
      String(this.costR),
      String(this.costP),
      salt.toString('base64'),
      derived.toString('base64'),
    ].join('$');
  }

  async verify(
    password: string,
    storedHash: string | null | undefined,
  ): Promise<boolean> {
    const candidateHash = storedHash ?? (await this.getDummyHash());
    const parsed = this.parseHash(candidateHash);
    if (!parsed) {
      await this.verifyDummy(password);
      return false;
    }

    const derived = await deriveKey(password, parsed.salt, parsed.hash.length, {
      N: parsed.N,
      r: parsed.r,
      p: parsed.p,
      maxmem: MAX_MEM,
    });

    if (!storedHash || derived.length !== parsed.hash.length) {
      return false;
    }

    return timingSafeEqual(derived, parsed.hash);
  }

  private getDummyHash(): Promise<string> {
    if (!this.dummyHashPromise) {
      this.dummyHashPromise = this.hash('smartfarms-dummy-timing-guard');
    }
    return this.dummyHashPromise;
  }

  private async verifyDummy(password: string): Promise<void> {
    const dummy = await this.getDummyHash();
    const parsed = this.parseHash(dummy);
    if (parsed) {
      await deriveKey(password, parsed.salt, parsed.hash.length, {
        N: parsed.N,
        r: parsed.r,
        p: parsed.p,
        maxmem: MAX_MEM,
      });
    }
  }

  private parseHash(serialized: string): {
    N: number;
    r: number;
    p: number;
    salt: Buffer;
    hash: Buffer;
  } | null {
    const parts = serialized.split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') {
      return null;
    }

    const N = Number(parts[1]);
    const r = Number(parts[2]);
    const p = Number(parts[3]);
    const isPowerOfTwo = N > 1 && (N & (N - 1)) === 0;
    if (
      !Number.isInteger(N) ||
      !Number.isInteger(r) ||
      !Number.isInteger(p) ||
      !isPowerOfTwo ||
      N > MAX_SCRYPT_N ||
      r <= 0 ||
      r > 16 ||
      p <= 0 ||
      p > 4
    ) {
      return null;
    }

    const salt = Buffer.from(parts[4], 'base64');
    const hash = Buffer.from(parts[5], 'base64');
    if (salt.length < 8 || hash.length < 32) {
      return null;
    }

    return { N, r, p, salt, hash };
  }
}
