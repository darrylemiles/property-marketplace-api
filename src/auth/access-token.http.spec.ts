import { INestApplication } from '@nestjs/common';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as argon2 from 'argon2';
import { ZodValidationPipe } from 'nestjs-zod';
import request from 'supertest';
import { vi } from 'vitest';
import { AppModule } from '../app.module.js';
import { PrismaService } from '../prisma/prisma.service.js';

const secret = vi.hoisted(() => {
  const value = 'test-only-secret-with-at-least-32-bytes';
  // AppModule validates the environment as soon as it is imported.
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
    JWT_SECRET: value,
    JWT_EXPIRES_IN: '120',
  });
  return value;
});

describe('Access token verification', () => {
  let app: INestApplication;
  const id = '019b7b40-0000-7000-8000-000000000001';
  const profile = {
    id,
    email: 'user@example.com',
    firstName: 'Test',
    lastName: 'User',
    role: 'USER',
    status: 'ACTIVE',
    createdAt: '2027-01-01T00:00:00.000Z',
  };
  const findUnique = vi.fn();
  const jwt = new JwtService({ secret });
  const noExpiry: JwtSignOptions = {
    algorithm: 'HS256',
    issuer: 'property-marketplace-api',
    audience: 'property-marketplace',
  };
  const valid: JwtSignOptions = { ...noExpiry, expiresIn: 60 };
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  const me = (token?: string) => {
    const call = request(app.getHttpServer()).get('/users/me');
    return token ? call.set('Authorization', `Bearer ${token}`) : call;
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({ user: { findUnique } })
      .compile();
    app = module.createNestApplication({ logger: false });
    app.useGlobalPipes(new ZodValidationPipe());
    await app.init();
  });
  beforeEach(() => {
    findUnique.mockReset();
    findUnique.mockResolvedValue(profile);
  });
  afterAll(async () => {
    await app?.close();
  });

  it('accepts the token from login without selecting the password hash', async () => {
    findUnique.mockResolvedValueOnce({
      ...profile,
      passwordHash: await argon2.hash('correct-password'),
    });
    const login = await request(app.getHttpServer())
      .post('/login')
      .send({ email: profile.email, password: 'correct-password' })
      .expect(200);

    const response = await me(login.body.accessToken)
      .expect(200)
      .expect('Cache-Control', 'no-store');

    expect(response.body).toEqual({ data: profile });
    const query = findUnique.mock.lastCall?.[0];
    expect(query.where).toEqual({ id });
    expect(query.select).not.toHaveProperty('passwordHash');
  });

  it.each([
    ['missing', undefined],
    ['malformed', 'not-a-token'],
    [
      'signed with another secret',
      new JwtService({ secret: 'x'.repeat(32) }).sign({ sub: id }, valid),
    ],
    ['expired', jwt.sign({ sub: id, exp: 1 }, noExpiry)],
    ['without an expiry', jwt.sign({ sub: id }, noExpiry)],
    [
      'for another audience',
      jwt.sign({ sub: id }, { ...valid, audience: 'other' }),
    ],
    [
      'from another issuer',
      jwt.sign({ sub: id }, { ...valid, issuer: 'other' }),
    ],
    [
      'using another algorithm',
      jwt.sign({ sub: id }, { ...valid, algorithm: 'HS512' }),
    ],
    ['unsigned', `${encode({ alg: 'none' })}.${encode({ sub: id })}.`],
    ['without a subject', jwt.sign({}, valid)],
  ])('rejects a token that is %s', async (_case, token) => {
    const response = await me(token)
      .expect(401)
      .expect('WWW-Authenticate', 'Bearer');
    expect(response.body.message).toBe('Authentication required');
  });

  it.each([
    ['deleted', null],
    ['inactive', { ...profile, status: 'INACTIVE' }],
    ['suspended', { ...profile, status: 'SUSPENDED' }],
  ])('rejects a valid token for a %s account', async (_case, user) => {
    findUnique.mockResolvedValue(user);
    await me(jwt.sign({ sub: id }, valid)).expect(401);
  });

  it('reports a database failure as 500, not as a bad token', async () => {
    findUnique.mockRejectedValue(new Error('database unavailable'));
    await me(jwt.sign({ sub: id }, valid)).expect(500);
  });

  it.each(['/', '/health'])('keeps GET %s public', async (path) => {
    await request(app.getHttpServer()).get(path).expect(200);
  });

  it('keeps registration public', async () => {
    await request(app.getHttpServer()).post('/register').send({}).expect(400);
  });
});
