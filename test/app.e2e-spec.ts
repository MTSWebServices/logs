import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe.each(['log', 'logs'])('/%s', (prefix) => {
    it.each(['log', 'warn', 'error', 'debug', 'verbose'])(
      'POST /%s',
      async (level) => {
        await request(app.getHttpServer())
          .post(`/${prefix}/${level}`)
          .send({ foo: 'bar' })
          .set('user-agent', 'test-agent')
          .set('x-real-ip', '127.0.0.1')
          .set('x-trace-id', 'trace-123')
          .expect(201)
          .expect('');
      },
    );
  });

  it('GET /metrics exposes Prometheus metrics', async () => {
    await request(app.getHttpServer())
      .get('/metrics')
      .expect(200)
      .expect(/# TYPE process_cpu_user_seconds_total counter/);
  });
});
