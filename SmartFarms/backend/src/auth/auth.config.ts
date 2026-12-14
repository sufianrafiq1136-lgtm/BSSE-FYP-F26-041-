import { ConfigService } from '@nestjs/config';
import { MIN_JWT_SECRET_BYTES } from './auth.constants';

const PLACEHOLDER_SECRET_FRAGMENT = 'replace_with_';

export interface AuthRuntimeConfig {
  jwtAccessSecret: string;
  jwtIssuer: string;
  jwtAudience: string;
  corsOrigin: string;
  cookieSecure: boolean;
  cookieSameSite: 'lax' | 'strict' | 'none';
}

export function readAuthConfig(config: ConfigService): AuthRuntimeConfig {
  const jwtAccessSecret = config.getOrThrow<string>('JWT_ACCESS_SECRET');
  if (
    Buffer.byteLength(jwtAccessSecret, 'utf8') < MIN_JWT_SECRET_BYTES ||
    jwtAccessSecret.toLowerCase().includes(PLACEHOLDER_SECRET_FRAGMENT)
  ) {
    throw new Error(
      `JWT_ACCESS_SECRET must be a strong non-placeholder secret of at least ${MIN_JWT_SECRET_BYTES} bytes.`,
    );
  }

  const nodeEnv = config.get<string>('NODE_ENV', 'development');
  const isProduction = nodeEnv === 'production';

  const rawCookieSecure = config.get<string>('COOKIE_SECURE');
  const cookieSecure =
    rawCookieSecure !== undefined
      ? rawCookieSecure.toLowerCase() === 'true'
      : isProduction;

  if (isProduction && !cookieSecure) {
    throw new Error(
      'COOKIE_SECURE cannot be disabled when NODE_ENV is production.',
    );
  }

  const rawSameSite = config
    .get<string>('COOKIE_SAME_SITE', 'lax')
    .toLowerCase();
  const cookieSameSite =
    rawSameSite === 'strict' || rawSameSite === 'none' ? rawSameSite : 'lax';

  if (cookieSameSite === 'none' && !cookieSecure) {
    throw new Error(
      'COOKIE_SAME_SITE=none requires COOKIE_SECURE=true.',
    );
  }

  const corsOrigin = config.get<string>('CORS_ORIGIN', 'http://localhost:3000');
  if (corsOrigin.trim() === '*') {
    throw new Error(
      'CORS_ORIGIN cannot be "*" when cookie credentials are enabled.',
    );
  }

  return {
    jwtAccessSecret,
    jwtIssuer: config.get<string>('JWT_ISSUER', 'smartfarms-api'),
    jwtAudience: config.get<string>('JWT_AUDIENCE', 'smartfarms-clients'),
    corsOrigin,
    cookieSecure,
    cookieSameSite,
  };
}
