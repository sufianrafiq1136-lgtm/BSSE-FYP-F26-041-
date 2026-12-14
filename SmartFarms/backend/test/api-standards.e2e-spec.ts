import {
  Body,
  Controller,
  Get,
  INestApplication,
  Logger,
  Post,
  Query,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Type } from 'class-transformer';
import { IsInt, IsString, Min, MinLength } from 'class-validator';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource, QueryFailedError } from 'typeorm';
import { AppModule } from './../src/app.module';

class SamplePayloadDto {
  @IsString()
  @MinLength(2)
  name: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  count: number;
}

class SampleQueryDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number;
}

@Controller('__test-standards')
class TestStandardsController {
  @Post('validate')
  validateBody(@Body() body: SamplePayloadDto) {
    return {
      isDtoInstance: body instanceof SamplePayloadDto,
      name: body.name,
      count: body.count,
      countType: typeof body.count,
    };
  }

  @Get('query')
  validateQuery(@Query() query: SampleQueryDto) {
    return {
      page: query.page,
      pageType: typeof query.page,
    };
  }

  @Get('db-error')
  throwDbError() {
    const driverError = Object.assign(
      new Error('relation "internal_secret_table" does not exist'),
      { code: '42P01' },
    );
    throw new QueryFailedError(
      'SELECT * FROM internal_secret_table',
      [],
      driverError,
    );
  }

  @Get('unhandled-error')
  throwUnhandledError() {
    throw new Error('secret internal crash message');
  }
}

describe('Backend API Standards (e2e)', () => {
  let app: INestApplication<App>;
  const query = jest.fn();

  beforeEach(async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [TestStandardsController],
    })
      .overrideProvider(DataSource)
      .useValue({ query })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  it('accepts valid payloads and transforms types into DTO instances', async () => {
    await request(app.getHttpServer())
      .post('/__test-standards/validate')
      .send({ name: 'alpha', count: '3' })
      .expect(201)
      .expect({
        isDtoInstance: true,
        name: 'alpha',
        count: 3,
        countType: 'number',
      });
  });

  it('transforms validated query parameters', async () => {
    await request(app.getHttpServer())
      .get('/__test-standards/query?page=2')
      .expect(200)
      .expect({
        page: 2,
        pageType: 'number',
      });
  });

  it('rejects non-whitelisted properties with standardized 400 error', async () => {
    const response = await request(app.getHttpServer())
      .post('/__test-standards/validate')
      .send({ name: 'alpha', count: 2, unexpectedField: 'blocked' })
      .expect(400);

    expect(response.body).toMatchObject({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Validation failed',
      path: '/__test-standards/validate',
    });
    expect(response.body.details).toEqual(
      expect.arrayContaining(['property unexpectedField should not exist']),
    );
    expect(typeof response.body.timestamp).toBe('string');
  });

  it('rejects invalid field constraints with validation details', async () => {
    const response = await request(app.getHttpServer())
      .post('/__test-standards/validate')
      .send({ name: 'a', count: 0 })
      .expect(400);

    expect(response.body).toMatchObject({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Validation failed',
      path: '/__test-standards/validate',
    });
    expect(Array.isArray(response.body.details)).toBe(true);
    expect(response.body.details.length).toBeGreaterThanOrEqual(2);
  });

  it('returns standardized 404 error for unknown routes', async () => {
    const response = await request(app.getHttpServer())
      .get('/does-not-exist')
      .expect(404);

    expect(response.body).toMatchObject({
      statusCode: 404,
      error: 'Not Found',
      path: '/does-not-exist',
    });
    expect(response.body.stack).toBeUndefined();
  });

  it('prevents internal database errors and stack traces from leaking', async () => {
    const response = await request(app.getHttpServer())
      .get('/__test-standards/db-error')
      .expect(500);

    expect(response.body).toMatchObject({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Internal server error',
      path: '/__test-standards/db-error',
    });
    expect(JSON.stringify(response.body)).not.toContain(
      'internal_secret_table',
    );
    expect(response.body.stack).toBeUndefined();
  });

  it('prevents unhandled exception details from leaking', async () => {
    const response = await request(app.getHttpServer())
      .get('/__test-standards/unhandled-error')
      .expect(500);

    expect(response.body).toMatchObject({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Internal server error',
      path: '/__test-standards/unhandled-error',
    });
    expect(JSON.stringify(response.body)).not.toContain(
      'secret internal crash message',
    );
    expect(response.body.stack).toBeUndefined();
  });
});
