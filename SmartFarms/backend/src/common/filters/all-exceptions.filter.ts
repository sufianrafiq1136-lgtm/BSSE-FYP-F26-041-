import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { EntityNotFoundError, QueryFailedError, TypeORMError } from 'typeorm';

export interface ApiErrorResponse {
  statusCode: number;
  error: string;
  message: string;
  details?: string[];
  path: string;
  timestamp: string;
}

const HTTP_STATUS_LABELS: Readonly<Record<number, string>> = {
  [HttpStatus.BAD_REQUEST]: 'Bad Request',
  [HttpStatus.UNAUTHORIZED]: 'Unauthorized',
  [HttpStatus.FORBIDDEN]: 'Forbidden',
  [HttpStatus.NOT_FOUND]: 'Not Found',
  [HttpStatus.METHOD_NOT_ALLOWED]: 'Method Not Allowed',
  [HttpStatus.CONFLICT]: 'Conflict',
  [HttpStatus.UNPROCESSABLE_ENTITY]: 'Unprocessable Entity',
  [HttpStatus.TOO_MANY_REQUESTS]: 'Too Many Requests',
  [HttpStatus.INTERNAL_SERVER_ERROR]: 'Internal Server Error',
  [HttpStatus.BAD_GATEWAY]: 'Bad Gateway',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'Service Unavailable',
  [HttpStatus.GATEWAY_TIMEOUT]: 'Gateway Timeout',
};

function getErrorLabel(statusCode: number): string {
  const known = HTTP_STATUS_LABELS[statusCode];
  if (known) {
    return known;
  }

  const enumName = HttpStatus[statusCode];
  if (typeof enumName === 'string') {
    return enumName
      .toLowerCase()
      .split('_')
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }

  return 'Error';
}

function getPgErrorCode(error: QueryFailedError): string | undefined {
  const driverError = error.driverError as { code?: unknown } | undefined;
  return typeof driverError?.code === 'string' ? driverError.code : undefined;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const request = http.getRequest<Request>();
    const path = request.originalUrl || request.url || '/';
    const normalizedPath = request.path || path.split('?')[0] || '/';
    const timestamp = new Date().toISOString();

    // Preserve the exact GET /health 503 contract consumed by tests and frontend.
    if (
      normalizedPath === '/health' &&
      exception instanceof ServiceUnavailableException
    ) {
      response.status(exception.getStatus()).json(exception.getResponse());
      return;
    }

    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const error = getErrorLabel(statusCode);

      if (statusCode >= 500) {
        this.logger.error(
          `HTTP ${statusCode} on ${request.method} ${normalizedPath}`,
          exception.stack,
        );
        const body: ApiErrorResponse = {
          statusCode,
          error,
          message:
            statusCode === Number(HttpStatus.SERVICE_UNAVAILABLE)
              ? 'Service unavailable'
              : 'Internal server error',
          path,
          timestamp,
        };
        response.status(statusCode).json(body);
        return;
      }

      const rawResponse = exception.getResponse();
      let message = error;
      let details: string[] | undefined;

      if (typeof rawResponse === 'string') {
        message = rawResponse;
      } else if (rawResponse && typeof rawResponse === 'object') {
        const rawMessage = (rawResponse as { message?: unknown }).message;
        if (Array.isArray(rawMessage)) {
          details = rawMessage.map((item) => String(item));
          message =
            statusCode === Number(HttpStatus.BAD_REQUEST)
              ? 'Validation failed'
              : (details[0] ?? error);
        } else if (typeof rawMessage === 'string' && rawMessage.length > 0) {
          message = rawMessage;
        }
      }

      const body: ApiErrorResponse = {
        statusCode,
        error,
        message,
        ...(details ? { details } : {}),
        path,
        timestamp,
      };
      response.status(statusCode).json(body);
      return;
    }

    if (exception instanceof EntityNotFoundError) {
      const body: ApiErrorResponse = {
        statusCode: HttpStatus.NOT_FOUND,
        error: getErrorLabel(HttpStatus.NOT_FOUND),
        message: 'Requested resource was not found.',
        path,
        timestamp,
      };
      response.status(HttpStatus.NOT_FOUND).json(body);
      return;
    }

    if (exception instanceof QueryFailedError) {
      const code = getPgErrorCode(exception);
      this.logger.error(
        `Database query failed on ${request.method} ${normalizedPath} (code: ${code ?? 'unknown'})`,
      );

      let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
      let message = 'Internal server error';

      if (code === '23505') {
        statusCode = HttpStatus.CONFLICT;
        message = 'A conflicting record already exists.';
      } else if (code === '23503') {
        statusCode = HttpStatus.BAD_REQUEST;
        message = 'Invalid reference to a related resource.';
      } else if (code === '22P02') {
        statusCode = HttpStatus.BAD_REQUEST;
        message = 'Invalid input syntax.';
      }

      const body: ApiErrorResponse = {
        statusCode,
        error: getErrorLabel(statusCode),
        message,
        path,
        timestamp,
      };
      response.status(statusCode).json(body);
      return;
    }

    if (exception instanceof TypeORMError) {
      this.logger.error(
        `Database error on ${request.method} ${normalizedPath}: ${exception.name}`,
      );
      const body: ApiErrorResponse = {
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        error: getErrorLabel(HttpStatus.INTERNAL_SERVER_ERROR),
        message: 'Internal server error',
        path,
        timestamp,
      };
      response.status(HttpStatus.INTERNAL_SERVER_ERROR).json(body);
      return;
    }

    this.logger.error(
      `Unhandled exception on ${request.method} ${normalizedPath}`,
      exception instanceof Error ? exception.stack : undefined,
    );
    const body: ApiErrorResponse = {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: getErrorLabel(HttpStatus.INTERNAL_SERVER_ERROR),
      message: 'Internal server error',
      path,
      timestamp,
    };
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json(body);
  }
}
