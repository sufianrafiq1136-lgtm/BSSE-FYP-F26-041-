const CSRF_COOKIE_NAME = "sf_csrf_token";

// In-memory fallback populated from login/refresh responses (never persisted to storage).
let memoryCsrfToken: string | null = null;

export function setMemoryCsrfToken(token: string | null): void {
  memoryCsrfToken = token;
}

export function clearMemoryCsrfToken(): void {
  memoryCsrfToken = null;
}

export function getCsrfToken(): string | null {
  if (typeof document !== "undefined") {
    const cookies = document.cookie ? document.cookie.split(";") : [];
    for (const rawCookie of cookies) {
      const idx = rawCookie.indexOf("=");
      if (idx <= 0) continue;
      const key = rawCookie.slice(0, idx).trim();
      if (key === CSRF_COOKIE_NAME) {
        const value = decodeURIComponent(rawCookie.slice(idx + 1).trim());
        if (value) {
          return value;
        }
      }
    }
  }
  return memoryCsrfToken;
}
