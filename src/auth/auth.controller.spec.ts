import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { vi } from 'vitest';

describe('AuthController', () => {
  let controller: AuthController;
  const login = vi.fn();

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: { login } }],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('delegates login to AuthService', async () => {
    const dto = { email: 'user@example.com', password: 'password' };
    const result = { expiresIn: 900 };
    login.mockResolvedValue(result);

    await expect(controller.login(dto)).resolves.toEqual(result);
    expect(login).toHaveBeenCalledWith(dto);
  });
});
