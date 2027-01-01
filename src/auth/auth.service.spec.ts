import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import { vi } from 'vitest';
import { AuthService } from './auth.service.js';
import { UsersService } from '../users/users.service.js';
import { LoginSchema } from './dto/login.dto.js';

describe('AuthService login', () => {
  const jwt = new JwtService({
    secret: 'test-only-secret-with-at-least-32-bytes',
    signOptions: { expiresIn: 900 },
  });
  const findByEmail = vi.fn<UsersService['findByEmail']>();
  let service: AuthService;
  let user: NonNullable<Awaited<ReturnType<UsersService['findByEmail']>>>;
  beforeAll(async () => {
    user = {
      id: '019b7b40-0000-7000-8000-000000000001',
      email: 'user@example.com',
      passwordHash: await argon2.hash('correct-password'),
      firstName: 'Test',
      lastName: 'User',
      role: 'USER',
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  });
  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: { findByEmail } },
        { provide: JwtService, useValue: jwt },
        {
          provide: ConfigService,
          useValue: new ConfigService({ JWT_EXPIRES_IN: 60 }),
        },
      ],
    }).compile();
    service = module.get(AuthService);
    findByEmail.mockReset();
    findByEmail.mockImplementation(async (email) =>
      email === user.email ? user : null,
    );
  });
  it('uses the configured lifetime for the token and response', async () => {
    const result = await service.login({
      email: ' USER@example.com ',
      password: 'correct-password',
    });
    const claims = jwt.verify(result.accessToken);
    expect(claims.sub).toBe(user.id);
    expect(claims.exp - claims.iat).toBe(60);
    expect(result).toEqual({
      accessToken: expect.any(String),
      tokenType: 'Bearer',
      expiresIn: 60,
    });
    expect(claims).not.toHaveProperty('passwordHash');
  });
  it.each([
    ['user@example.com', 'wrong-password'],
    ['missing@example.com', 'correct-password'],
  ])('rejects invalid credentials for %s', async (email, password) => {
    await expect(service.login({ email, password })).rejects.toMatchObject({
      status: 401,
      message: 'Invalid email or password',
    });
  });
  it.each(['INACTIVE', 'SUSPENDED'] as const)(
    'rejects %s accounts',
    async (status) => {
      findByEmail.mockResolvedValue({ ...user, status });
      await expect(
        service.login({ email: user.email, password: 'correct-password' }),
      ).rejects.toMatchObject({ status: 401 });
    },
  );
  it('propagates database failures', async () => {
    findByEmail.mockRejectedValue(new Error('database unavailable'));
    await expect(
      service.login({ email: user.email, password: 'correct-password' }),
    ).rejects.toThrow('database unavailable');
  });
  it('normalizes email and rejects malformed input and unknown fields', () => {
    expect(
      LoginSchema.parse({ email: ' USER@example.com ', password: 'secret' })
        .email,
    ).toBe(user.email);
    for (const input of [
      { email: 'invalid', password: 'secret' },
      { email: user.email, password: '' },
      { email: user.email, password: 'secret', role: 'ADMIN' },
    ]) {
      expect(LoginSchema.safeParse(input).success).toBe(false);
    }
  });
});
