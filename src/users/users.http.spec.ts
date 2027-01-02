import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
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
    RATE_LIMIT_REQUESTS: '1000',
  });
  return value;
});

const ID = '019b7b40-0000-7000-8000-000000000001';
const OTHER_ID = '019b7b40-0000-7000-8000-000000000002';

describe('Users and administration', () => {
  let app: INestApplication;
  let passwordHash: string;

  const user = {
    id: ID,
    email: 'user@example.com',
    firstName: 'Test',
    lastName: 'User',
    role: 'USER',
    status: 'ACTIVE',
    createdAt: '2027-01-01T00:00:00.000Z',
  };
  const admin = { ...user, role: 'ADMIN', email: 'admin@example.com' };
  const target = { ...user, id: OTHER_ID, email: 'other@example.com' };

  const db = {
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    moderationAction: { create: vi.fn() },
    $transaction: vi.fn(),
  };

  const token = new JwtService({ secret }).sign(
    { sub: ID },
    {
      algorithm: 'HS256',
      issuer: 'property-marketplace-api',
      audience: 'property-marketplace',
      expiresIn: 60,
    },
  );
  const call = (method: 'get' | 'post' | 'patch', path: string) =>
    request(app.getHttpServer())
      [method](path)
      .set('Authorization', `Bearer ${token}`);

  // The guard looks up the caller by ID; any other ID is the target.
  const signIn = (caller: object, other: object | null = target) =>
    db.user.findUnique.mockImplementation(
      ({ where }: { where: { id: string } }) =>
        Promise.resolve(where.id === ID ? caller : other),
    );

  beforeAll(async () => {
    passwordHash = await argon2.hash('current-password');
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(db)
      .compile();
    app = module.createNestApplication({ logger: false });
    app.useGlobalPipes(new ZodValidationPipe());
    await app.init();
  });
  beforeEach(() => {
    vi.resetAllMocks();
    signIn({ ...user, passwordHash });
    db.user.updateMany.mockResolvedValue({ count: 1 });
    db.$transaction.mockImplementation((work: unknown) =>
      Array.isArray(work)
        ? Promise.all(work)
        : (work as (client: typeof db) => unknown)(db),
    );
  });
  afterAll(async () => {
    await app?.close();
  });

  describe('own account', () => {
    it('updates only the supplied profile fields', async () => {
      db.user.update.mockResolvedValue({ ...user, firstName: 'New' });

      const response = await call('patch', '/users/me')
        .send({ firstName: '  New ' })
        .expect(200)
        .expect('Cache-Control', 'no-store');

      expect(response.body.data.firstName).toBe('New');
      const query = db.user.update.mock.lastCall?.[0];
      expect(query.where).toEqual({ id: ID });
      expect(query.data).toEqual({ firstName: 'New' });
      expect(query.select).not.toHaveProperty('passwordHash');
    });

    it.each([
      ['empty', {}],
      ['a role change', { firstName: 'A', role: 'ADMIN' }],
      ['a blank name', { lastName: '  ' }],
      ['a null name', { firstName: null }],
    ])('rejects a profile update that is %s', async (_case, body) => {
      await call('patch', '/users/me').send(body).expect(400);
      expect(db.user.update).not.toHaveBeenCalled();
    });

    it('changes the password when the current one matches', async () => {
      await call('post', '/users/me/change-password')
        .send({
          currentPassword: 'current-password',
          newPassword: 'a-new-long-password',
        })
        .expect(204);

      const query = db.user.updateMany.mock.lastCall?.[0];
      expect(query.where).toEqual({ id: ID, passwordHash });
      await expect(
        argon2.verify(query.data.passwordHash, 'a-new-long-password'),
      ).resolves.toBe(true);
    });

    it.each([
      [403, 'wrong-password', 'a-new-long-password'],
      [400, 'current-password', 'short'],
    ])(
      'answers %i for a bad password change',
      async (status, currentPassword, newPassword) => {
        await call('post', '/users/me/change-password')
          .send({ currentPassword, newPassword })
          .expect(status);
        expect(db.user.updateMany).not.toHaveBeenCalled();
      },
    );

    it('deactivates an active account after checking the password', async () => {
      await call('post', '/users/me/deactivate')
        .send({ password: 'current-password' })
        .expect(204);

      expect(db.user.updateMany).toHaveBeenCalledWith({
        where: { id: ID, status: 'ACTIVE' },
        data: { status: 'INACTIVE' },
      });
    });

    it('does not deactivate with a wrong password', async () => {
      await call('post', '/users/me/deactivate')
        .send({ password: 'wrong-password' })
        .expect(403);
      expect(db.user.updateMany).not.toHaveBeenCalled();
    });

    it('does not let an admin deactivate their account', async () => {
      signIn({ ...admin, passwordHash });
      await call('post', '/users/me/deactivate')
        .send({ password: 'current-password' })
        .expect(403);
      expect(db.user.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('public profile', () => {
    it('shows an active user without a token or private fields', async () => {
      db.user.findFirst.mockResolvedValue({
        id: OTHER_ID,
        firstName: 'Jane',
        lastName: 'Doe',
      });

      const response = await request(app.getHttpServer())
        .get(`/users/${OTHER_ID}`)
        .expect(200);

      expect(response.body).toEqual({
        data: { id: OTHER_ID, displayName: 'Jane Doe' },
      });
      expect(db.user.findFirst).toHaveBeenCalledWith({
        where: { id: OTHER_ID, status: 'ACTIVE' },
        select: { id: true, firstName: true, lastName: true },
      });
    });

    it('hides a missing or inactive user', async () => {
      db.user.findFirst.mockResolvedValue(null);
      await request(app.getHttpServer()).get(`/users/${OTHER_ID}`).expect(404);
    });

    it('rejects a malformed id', async () => {
      await request(app.getHttpServer()).get('/users/abc').expect(400);
    });
  });

  describe('admin', () => {
    it.each([
      ['get', '/admin/users'],
      ['get', `/admin/users/${OTHER_ID}`],
      ['post', `/admin/users/${OTHER_ID}/suspend`],
      ['post', `/admin/users/${OTHER_ID}/unsuspend`],
    ] as const)('forbids a normal user: %s %s', async (method, path) => {
      await call(method, path).send({ reason: 'Spam' }).expect(403);
      expect(db.user.updateMany).not.toHaveBeenCalled();
    });

    it('requires a token', async () => {
      await request(app.getHttpServer()).get('/admin/users').expect(401);
    });

    it('lists users with filters, paging and totals', async () => {
      signIn(admin);
      db.user.findMany.mockResolvedValue([target]);
      db.user.count.mockResolvedValue(11);

      const response = await call(
        'get',
        '/admin/users?page=2&limit=5&q=jane&status=ACTIVE',
      )
        .expect(200)
        .expect('Cache-Control', 'no-store');

      expect(response.body).toEqual({
        data: [target],
        meta: { page: 2, limit: 5, total: 11, totalPages: 3 },
      });
      const query = db.user.findMany.mock.lastCall?.[0];
      expect(query).toMatchObject({
        skip: 5,
        take: 5,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      });
      expect(query.where.status).toBe('ACTIVE');
      expect(query.where.OR).toHaveLength(3);
      expect(query.select).not.toHaveProperty('passwordHash');
    });

    it.each(['limit=101', 'page=0', 'status=DELETED', 'role=ADMIN'])(
      'rejects the list query %s',
      async (query) => {
        signIn(admin);
        await call('get', `/admin/users?${query}`).expect(400);
      },
    );

    it('reads one user and answers 404 when missing', async () => {
      signIn(admin);
      const found = await call('get', `/admin/users/${OTHER_ID}`).expect(200);
      expect(found.body.data).toEqual(target);

      signIn(admin, null);
      await call('get', `/admin/users/${OTHER_ID}`).expect(404);
    });

    it.each([
      ['suspend', 'ACTIVE', 'SUSPENDED', 'USER_SUSPEND'],
      ['unsuspend', 'SUSPENDED', 'ACTIVE', 'USER_UNSUSPEND'],
    ])('can %s a user with an audit record', async (verb, from, to, action) => {
      signIn(admin);

      await call('post', `/admin/users/${OTHER_ID}/${verb}`)
        .send({ reason: ' Spam ' })
        .expect(200);

      expect(db.user.updateMany).toHaveBeenCalledWith({
        where: { id: OTHER_ID, role: 'USER', status: from },
        data: { status: to },
      });
      expect(db.moderationAction.create).toHaveBeenCalledWith({
        data: { adminId: ID, targetUserId: OTHER_ID, action, reason: 'Spam' },
      });
    });

    it('requires a reason', async () => {
      signIn(admin);
      await call('post', `/admin/users/${OTHER_ID}/suspend`)
        .send({ reason: ' ' })
        .expect(400);
    });

    it.each([
      [404, null],
      [403, { ...target, role: 'ADMIN' }],
      [409, { ...target, status: 'SUSPENDED' }],
    ])('answers %i when a user cannot be suspended', async (status, other) => {
      signIn(admin, other);
      db.user.updateMany.mockResolvedValue({ count: 0 });

      await call('post', `/admin/users/${OTHER_ID}/suspend`)
        .send({ reason: 'Spam' })
        .expect(status);
      expect(db.moderationAction.create).not.toHaveBeenCalled();
    });
  });
});
