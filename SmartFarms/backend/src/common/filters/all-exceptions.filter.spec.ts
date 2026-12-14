import {
  ArgumentsHost,
  BadRequestException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { EntityNotFoundError, QueryFailedError, TypeORMError } from 'typeorm';
import { AllExceptionsFilter } from './all-exceptions.filter';

describe('AllExceptionsFilter', () => {
  let filter: AllExceptionsFilter;
  let statusMock: jest.Mock;
  let jsonMock: jest.Mock;

  const createHost = (path: string, method = 'GET'): ArgumentsHost => {
    jsonMock = jest.fn();
    statusMock = jest.fn().mockReturnValue({ json: jsonMock });

    return {
      switchToHttp: () => ({
        getResponse: () => ({ status: statusMock }),
        getRequest: () => ({ method, path, originalUrl: path, url: path }),
      }),
    } as unknown as ArgumentsHost;
  };

  beforeEach(() => {
    filter = new AllExceptionsFilter();
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('preserves the exact GET /health 503 contract', () => {
    const host = createHost('/health');
    const exception = new ServiceUnavailableException({
      status: 'error',
      database: 'down',
    });

    filter.catch(exception, host);

    expect(statusMock).toHaveBeenCalledWith(503);
    expect(jsonMock).toHaveBeenCalledWith({
      status: 'error',
      database: 'down',
    });
  });

  it('formats validation BadRequestException responses with details', () => {
    const host = createHost('/items', 'POST');
    const exception = new BadRequestException({
      message: ['property extra should not exist', 'name must be a string'],
      error: 'Bad Request',
      statusCode: 400,
    });

    filter.catch(exception, host);

    expect(statusMock).toHaveBeenCalledWith(400);
    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        error: 'Bad Request',
        message: 'Validation failed',
        details: ['property extra should not exist', 'name must be a string'],
        path: '/items',
      }),
    );
  });

  it('maps PostgreSQL unique violation (23505) to 409 without leaking SQL', () => {
    const host = createHost('/items', 'POST');
    const driverError = Object.assign(
      new Error('duplicate key value violates unique constraint "users_email"'),
      { code: '23505', detail: 'Key (email)=(secret@example.com) already exists.' },
    );
    const exception = new QueryFailedError(
      'INSERT INTO users (email) VALUES ($1)',
      ['secret@example.com'],
      driverError,
    );

    filter.catch(exception, host);

    expect(statusMock).toHaveBeenCalledWith(409);
    const payload = jsonMock.mock.calls[0][0] as Record<string, unknown>;
    expect(payload).toMatchObject({
      statusCode: 409,
      error: 'Conflict',
      message: 'A conflicting record already exists.',
      path: '/items',
    });
    expect(JSON.stringify(payload)).not.toContain('users_email');
    expect(JSON.stringify(payload)).not.toContain('INSERT INTO');
    expect(JSON.stringify(payload)).not.toContain('secret@example.com');
  });

  it('maps unknown QueryFailedError and TypeORMError to generic 500 without leaking internals', () => {
    const host = createHost('/items', 'GET');
    const driverError = Object.assign(
      new Error('syntax error at or near "SECRET_TABLE"'),
      { code: '42601' },
    );
    const exception = new QueryFailedError(
      'SELECT * FROM SECRET_TABLE',
      [],
      driverError,
    );

    filter.catch(exception, host);

    expect(statusMock).toHaveBeenCalledWith(500);
    const payload = jsonMock.mock.calls[0][0] as Record<string, unknown>;
    expect(payload).toMatchObject({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Internal server error',
      path: '/items',
    });
    expect(JSON.stringify(payload)).not.toContain('SECRET_TABLE');
    expect(payload.stack).toBeUndefined();

    const genericDbHost = createHost('/items', 'GET');
    filter.catch(new TypeORMError('internal connection pool leak'), genericDbHost);
    expect(statusMock).toHaveBeenCalledWith(500);
    expect(JSON.stringify(jsonMock.mock.calls[0][0])).not.toContain(
      'connection pool leak',
    );
  });

  it('maps EntityNotFoundError to 404 without leaking entity criteria', () => {
    const host = createHost('/items/99', 'GET');
    const exception = new EntityNotFoundError('InternalEntity', { id: 99 });

    filter.catch(exception, host);

    expect(statusMock).toHaveBeenCalledWith(404);
    const payload = jsonMock.mock.calls[0][0] as Record<string, unknown>;
    expect(payload).toMatchObject({
      statusCode: 404,
      error: 'Not Found',
      message: 'Requested resource was not found.',
      path: '/items/99',
    });
    expect(JSON.stringify(payload)).not.toContain('InternalEntity');
  });

  it('maps unhandled Error to generic 500 without exposing message or stack', () => {
    const host = createHost('/crash', 'GET');
    const exception = new Error('sensitive internal stack detail');

    filter.catch(exception, host);

    expect(statusMock).toHaveBeenCalledWith(500);
    const payload = jsonMock.mock.calls[0][0] as Record<string, unknown>;
    expect(payload).toMatchObject({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Internal server error',
      path: '/crash',
    });
    expect(JSON.stringify(payload)).not.toContain('sensitive internal stack');
    expect(payload.stack).toBeUndefined();
  });
});
