import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readAuthConfig } from '../auth.config';
import {
  ACCESS_TOKEN_COOKIE,
  CSRF_HEADER,
  CSRF_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
} from '../auth.constants';
import type { AuthenticatedRequest } from '../auth.types';
import { timingSafeEqualStrings } from '../crypto/token-hash.util';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const method = (req.method || 'GET').toUpperCase();
    if (SAFE_METHODS.has(method)) {
      return true;
    }

    const hasAuthCookie = Boolean(
      req.cookies?.[ACCESS_TOKEN_COOKIE] || req.cookies?.[REFRESH_TOKEN_COOKIE],
    );
    const authHeader = req.headers.authorization;
    const hasBearerHeader =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ');

    // Prevent mixed cookie + Bearer transport from bypassing CSRF enforcement.
    if (hasAuthCookie && hasBearerHeader) {
      throw new ForbiddenException('Ambiguous authentication transport.');
    }

    // Pure Bearer-authenticated controller requests do not rely on browser cookies.
    if (!hasAuthCookie) {
      return true;
    }

    const authConfig = readAuthConfig(this.configService);
    const originHeader = req.headers.origin;
    if (typeof originHeader === 'string' && originHeader.length > 0) {
      if (originHeader !== authConfig.corsOrigin) {
        throw new ForbiddenException('Invalid request origin.');
      }
    } else if (
      typeof req.headers.referer === 'string' &&
      req.headers.referer.length > 0
    ) {
      let refererOrigin: string;
      try {
        refererOrigin = new URL(req.headers.referer).origin;
      } catch {
        throw new ForbiddenException('Invalid request referer.');
      }
      if (refererOrigin !== authConfig.corsOrigin) {
        throw new ForbiddenException('Invalid request referer.');
      }
    }

    const cookieToken = req.cookies?.[CSRF_TOKEN_COOKIE];
    const headerRaw = req.headers[CSRF_HEADER];
    const headerToken = Array.isArray(headerRaw) ? headerRaw[0] : headerRaw;

    if (
      !cookieToken ||
      !headerToken ||
      !timingSafeEqualStrings(cookieToken, headerToken)
    ) {
      throw new ForbiddenException('Invalid or missing CSRF token.');
    }

    return true;
  }
}
