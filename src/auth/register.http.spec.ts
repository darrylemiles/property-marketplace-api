import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ZodValidationPipe } from 'nestjs-zod';
import * as argon2 from 'argon2';
import request from 'supertest';
import { AuthModule } from './auth.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';

describe('Registration HTTP contract', () => {
  let app: INestApplication;
  const users = new Map<string, Prisma.UserCreateInput>();
  const input = {
    email: ' NEW@example.com ',
    password: 'correct-password',
    firstName: ' Jane ',
    lastName: ' Doe ',
  };
  let databaseFailure = false;
  beforeAll(async () => {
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
          create: async ({ data }: { data: Prisma.UserCreateInput }) => {
            if (databaseFailure) throw new Error('database unavailable');
            if (users.has(data.email))
              throw new Prisma.PrismaClientKnownRequestError('duplicate', {
                code: 'P2002',
                clientVersion: '7',
                meta: { target: ['email'] },
              });
            users.set(data.email, data);
            return { ...data, id: 'user-id', status: 'ACTIVE' };
          },
          findUnique: async ({ where }: { where: { email: string } }) => {
            const user = users.get(where.email);
            return user ? { ...user, id: 'user-id', status: 'ACTIVE' } : null;
          },
        },
      })
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ZodValidationPipe());
    await app.init();
  });
  beforeEach(() => {
    users.clear();
    databaseFailure = false;
  });
  afterAll(async () => {
    await app?.close();
  });
  it('persists normalized names/email and an Argon2id hash, then permits login', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/register')
      .send(input)
      .expect(202)
      .expect('Cache-Control', 'no-store');
    expect(response.body).toEqual({ message: expect.any(String) });
    const stored = users.get('new@example.com');
    expect(stored).toMatchObject({ firstName: 'Jane', lastName: 'Doe' });
    expect(stored?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(await argon2.verify(stored!.passwordHash, input.password)).toBe(
      true,
    );
    await request(app.getHttpServer())
      .post('/api/v1/login')
      .send({ email: 'new@example.com', password: input.password })
      .expect(200);
  });
  it('rejects duplicate emails without replacing credentials', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/register')
      .send(input)
      .expect(202);
    const original = users.get('new@example.com');
    const duplicate = await request(app.getHttpServer())
      .post('/api/v1/register')
      .send({ ...input, password: 'different-password' })
      .expect(409);
    expect(duplicate.body).toMatchObject({
      statusCode: 409,
      error: 'Conflict',
      message: 'User already exists',
    });
    expect(users.get('new@example.com')).toBe(original);
  });
  it.each([
    { email: 'invalid' },
    { password: 'short' },
    { password: 'x'.repeat(129) },
    { firstName: ' ' },
    { lastName: 'x'.repeat(101) },
    { role: 'ADMIN' },
    { status: 'ACTIVE' },
    { firstName: null },
  ])('rejects invalid or privileged fields: %j', async (override) => {
    await request(app.getHttpServer())
      .post('/api/v1/register')
      .send({ ...input, ...override })
      .expect(400);
    expect(users.size).toBe(0);
  });
  it('does not report success when persistence fails', async () => {
    databaseFailure = true;
    await request(app.getHttpServer())
      .post('/api/v1/register')
      .send(input)
      .expect(500);
  });
});
