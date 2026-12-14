export const ACCESS_TOKEN_COOKIE = 'sf_access_token';
export const REFRESH_TOKEN_COOKIE = 'sf_refresh_token';
export const CSRF_TOKEN_COOKIE = 'sf_csrf_token';

export const CSRF_HEADER = 'x-csrf-token';
export const DEVICE_ID_HEADER = 'x-device-id';
export const DEVICE_KEY_HEADER = 'x-device-key';

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
export const ACCESS_TOKEN_TTL_LABEL = '15m';

export const SMARTPHONE_REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const CONTROLLER_REFRESH_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

export const MIN_JWT_SECRET_BYTES = 32;
export const JWT_ALGORITHM = 'HS256' as const;
