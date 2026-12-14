import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ACCESS_TOKEN_COOKIE,
  CSRF_HEADER,
  CSRF_TOKEN_COOKIE,
} from '../auth.constants';
import { CsrfGuard } from './csrf.guard';

describe('CsrfGuard', () => {
  const configService = {
    getOrThrow: (key: string) => {
      if (key === 'JWT_ACCESS_SECRET') {
        return '12345678901234567890123456789012_test_secret';
      }
      throw new Error(`Unexpected key: ${key}`);
    },
    get: (key: string, defaultValue?: string) => {
      if (key === 'CORS_ORIGIN') {
        return 'http://localhost:3000';
      }
      return defaultValue;
    },
  } as unknown as ConfigService;

  const guard = new CsrfGuard(configService);

  const createContext = (req: Record<string, unknown>): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => req,
      }),
    }) as unknown as ExecutionContext;

  it('allows safe GET requests without CSRF header', () => {
    const ctx = createContext({
      method: 'GET',
      headers: {},
      cookies: { [ACCESS_TOKEN_COOKIE]: 'token' },
    });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('allows Bearer-authenticated requests without CSRF header', () => {
    const ctx = createContext({
      method: 'POST',
      headers: { authorization: 'Bearer controller-jwt' },
      cookies: {},
    });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('rejects cookie-authenticated POST when CSRF header is missing', () => {
    const ctx = createContext({
      method: 'POST',
      headers: { origin: 'http://localhost:3000' },
      cookies: {
        [ACCESS_TOKEN_COOKIE]: 'cookie-jwt',
        [CSRF_TOKEN_COOKIE]: 'csrf-secret',
      },
    });
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('rejects cookie-authenticated POST when Origin header does not match CORS_ORIGIN', () => {
    const ctx = createContext({
      method: 'POST',
      headers: {
        origin: 'https://evil.example',
        [CSRF_HEADER]: 'csrf-secret',
      },
      cookies: {
        [ACCESS_TOKEN_COOKIE]: 'cookie-jwt',
        [CSRF_TOKEN_COOKIE]: 'csrf-secret',
      },
    });
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('allows cookie-authenticated POST when Origin and CSRF tokens match', () => {
    const ctx = createContext({
      method: 'POST',
      headers: {
        origin: 'http://localhost:3000',
        [CSRF_HEADER]: 'csrf-secret',
      },
      cookies: {
        [ACCESS_TOKEN_COOKIE]: 'cookie-jwt',
        [CSRF_TOKEN_COOKIE]: 'csrf-secret',
      },
    });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('rejects mixed cookie and Bearer header transport to prevent CSRF bypass', () => {
    const ctx = createContext({
      method: 'POST',
      headers: {
        authorization: 'Bearer spoofed-header',
      },
      cookies: {
        [ACCESS_TOKEN_COOKIE]: 'cookie-jwt',
        [CSRF_TOKEN_COOKIE]: 'csrf-secret',
      },
    });
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('rejects invalid Referer origin when Origin header is absent', () => {
    const ctx = createContext({
      method: 'POST',
      headers: {
        referer: 'https://evil.example/page',
        [CSRF_HEADER]: 'csrf-secret',
      },
      cookies: {
        [ACCESS_TOKEN_COOKIE]: 'cookie-jwt',
        [CSRF_TOKEN_COOKIE]: 'csrf-secret',
      },
    });
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});
