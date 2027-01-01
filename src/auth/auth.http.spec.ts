import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { INestApplication } from '@nestjs/common';
import { ZodValidationPipe } from 'nestjs-zod';
import * as argon2 from 'argon2';
import request from 'supertest';
import { AuthModule } from './auth.module.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('Login HTTP contract', () => {
  let app: INestApplication;
  beforeAll(async () => {
    const passwordHash = await argon2.hash('correct-password');
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          load: [
            () => ({
              JWT_SECRET: 'test-only-secret-with-at-least-32-bytes',
              JWT_EXPIRES_IN: 120,
            }),
          ],
        }),
        AuthModule,
      ],
    })
      .overrideProvider(PrismaService)
      .useValue({
        user: {
          findUnique: async ({ where }: { where: { email: string } }) =>
            where.email === 'user@example.com'
              ? { id: 'user-id', passwordHash, status: 'ACTIVE' }
              : null,
        },
      })
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ZodValidationPipe());
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
  });
  it('returns 200 with a bearer token and disables caching', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/login')
      .send({ email: ' USER@example.com ', password: 'correct-password' })
      .expect(200)
      .expect('Cache-Control', 'no-store');
    expect(response.body).toEqual({
      accessToken: expect.any(String),
      tokenType: 'Bearer',
      expiresIn: 120,
    });
  });
  it('returns 401 for incorrect credentials', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/login')
      .send({ email: 'user@example.com', password: 'incorrect' })
      .expect(401);
  });
  it('returns 400 for unknown writable fields', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/login')
      .send({
        email: 'user@example.com',
        password: 'correct-password',
        role: 'ADMIN',
      })
      .expect(400);
  });
});
