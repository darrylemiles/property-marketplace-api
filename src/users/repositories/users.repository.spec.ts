import { Test } from '@nestjs/testing';
import { vi } from 'vitest';
import { PrismaService } from '../../prisma/prisma.service.js';
import { UsersModule } from '../users.module.js';
import { UsersRepository } from './users.repository.js';

describe('UsersRepository', () => {
  it('resolves through UsersModule and returns a missing user as null', async () => {
    const findUnique = vi.fn().mockResolvedValue(null);
    const module = await Test.createTestingModule({ imports: [UsersModule] })
      .overrideProvider(PrismaService)
      .useValue({ user: { findUnique } })
      .compile();

    const repository = module.get(UsersRepository);
    await expect(
      repository.findByEmail('missing@example.com'),
    ).resolves.toBeNull();
    expect(findUnique).toHaveBeenCalledWith({
      where: { email: 'missing@example.com' },
    });
    await module.close();
  });
});
