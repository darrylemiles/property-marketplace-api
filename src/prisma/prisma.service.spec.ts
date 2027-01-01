import { ConfigService } from '@nestjs/config';
import { vi } from 'vitest';
import { PrismaService } from './prisma.service.js';

describe('PrismaService', () => {
  it('rejects missing database configuration', () => {
    expect(() => new PrismaService(new ConfigService({}))).toThrow('DATABASE_URL');
  });

  it('disconnects the client on module shutdown', async () => {
    const service = new PrismaService(
      new ConfigService({ DATABASE_URL: 'postgresql://localhost/test' }),
    );
    const disconnect = vi.spyOn(service, '$disconnect').mockResolvedValue();

    await service.onModuleDestroy();

    expect(disconnect).toHaveBeenCalledOnce();
  });
});
