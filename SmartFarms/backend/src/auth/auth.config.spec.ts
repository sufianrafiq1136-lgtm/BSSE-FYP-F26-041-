import { ConfigService } from '@nestjs/config';
import { readAuthConfig } from './auth.config';

function createMockConfig(values: Record<string, string | undefined>): ConfigService {
  return {
    getOrThrow: (key: string) => {
      const value = values[key];
      if (value === undefined) {
        throw new Error(`Missing key: ${key}`);
      }
      return value;
    },
    get: (key: string, defaultValue?: string) => {
      return values[key] ?? defaultValue;
    },
  } as unknown as ConfigService;
}

describe('readAuthConfig', () => {
  const validSecret = 'a-strong-random-test-secret-with-at-least-32-bytes';

  it('accepts a valid development configuration', () => {
    const cfg = readAuthConfig(
      createMockConfig({
        NODE_ENV: 'development',
        JWT_ACCESS_SECRET: validSecret,
        CORS_ORIGIN: 'http://localhost:3000',
      }),
    );
    expect(cfg.cookieSecure).toBe(false);
    expect(cfg.cookieSameSite).toBe('lax');
    expect(cfg.corsOrigin).toBe('http://localhost:3000');
  });

  it('rejects short or placeholder JWT secrets', () => {
    expect(() =>
      readAuthConfig(createMockConfig({ JWT_ACCESS_SECRET: 'too-short' })),
    ).toThrow('JWT_ACCESS_SECRET');

    expect(() =>
      readAuthConfig(
        createMockConfig({
          JWT_ACCESS_SECRET: 'replace_with_at_least_32_bytes_random_secret',
        }),
      ),
    ).toThrow('JWT_ACCESS_SECRET');
  });

  it('enforces COOKIE_SECURE=true in production', () => {
    expect(() =>
      readAuthConfig(
        createMockConfig({
          NODE_ENV: 'production',
          JWT_ACCESS_SECRET: validSecret,
          COOKIE_SECURE: 'false',
        }),
      ),
    ).toThrow('COOKIE_SECURE');

    const prodCfg = readAuthConfig(
      createMockConfig({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: validSecret,
      }),
    );
    expect(prodCfg.cookieSecure).toBe(true);
  });

  it('rejects SameSite=none without COOKIE_SECURE=true', () => {
    expect(() =>
      readAuthConfig(
        createMockConfig({
          NODE_ENV: 'development',
          JWT_ACCESS_SECRET: validSecret,
          COOKIE_SAME_SITE: 'none',
          COOKIE_SECURE: 'false',
        }),
      ),
    ).toThrow('COOKIE_SAME_SITE=none');
  });

  it('rejects wildcard CORS_ORIGIN when cookie credentials are enabled', () => {
    expect(() =>
      readAuthConfig(
        createMockConfig({
          JWT_ACCESS_SECRET: validSecret,
          CORS_ORIGIN: '*',
        }),
      ),
    ).toThrow('CORS_ORIGIN');
  });
});
