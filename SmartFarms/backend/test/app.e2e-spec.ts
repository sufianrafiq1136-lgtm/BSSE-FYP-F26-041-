import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module';
import { configureHttpApp } from './../src/common/app.config';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;
  const query = jest.fn();

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DataSource)
      .useValue({
        query,
        options: { type: 'postgres' },
        entityMetadatas: [],
        getRepository: jest.fn(() => ({})),
      })
      .compile();

    app = moduleFixture.createNestApplication();
    configureHttpApp(app);
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('returns 200 when the database probe succeeds', async () => {
    query.mockResolvedValueOnce([{ '?column?': 1 }]);
    await request(app.getHttpServer()).get('/health').expect(200, {
      status: 'ok',
      database: 'up',
    });
    expect(query).toHaveBeenCalledWith('SELECT 1');
  });

  it('returns 503 when the database probe fails', async () => {
    query.mockRejectedValueOnce(new Error('connection unavailable'));
    await request(app.getHttpServer()).get('/health').expect(503, {
      status: 'error',
      database: 'down',
    });
  });

  afterEach(async () => {
    await app.close();
  });
});
