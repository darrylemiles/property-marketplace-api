import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import type { Request } from 'express';
import { UsersRepository } from './repositories/users.repository.js';
import type { Prisma, UserRole } from '../generated/prisma/client.js';
import type {
  ChangePasswordDto,
  ListUsersDto,
  UpdateProfileDto,
} from './dto/users.dto.js';

export type AuthenticatedRequest = Request & {
  user: { id: string; role: UserRole };
};

@Injectable()
export class UsersService {
  constructor(private readonly usersRepository: UsersRepository) {}

  async findByEmail(email: string) {
    return this.usersRepository.findByEmail(email);
  }

  async findProfileById(id: string) {
    return this.usersRepository.findProfileById(id);
  }

  async createUser(
    data: Pick<
      Prisma.UserCreateInput,
      'email' | 'passwordHash' | 'firstName' | 'lastName'
    >,
  ) {
    return this.usersRepository.createUser(data);
  }

  async updateProfile(id: string, data: UpdateProfileDto) {
    return this.usersRepository.updateProfile(id, data);
  }

  async changePassword(id: string, dto: ChangePasswordDto) {
    const currentHash = await this.verifyPassword(id, dto.currentPassword);
    const newHash = await argon2.hash(dto.newPassword, {
      type: argon2.argon2id,
    });
    if (
      !(await this.usersRepository.replacePassword(id, currentHash, newHash))
    ) {
      throw new ConflictException('Password was changed by another request');
    }
  }

  async deactivate(user: AuthenticatedRequest['user'], password: string) {
    // Admins are provisioned out of band and could not be reactivated here.
    if (user.role === 'ADMIN') {
      throw new ForbiddenException('Admin accounts cannot be deactivated');
    }
    await this.verifyPassword(user.id, password);
    await this.usersRepository.deactivate(user.id);
  }

  async getPublicProfile(id: string) {
    const user = await this.usersRepository.findPublicById(id);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return { id: user.id, displayName: `${user.firstName} ${user.lastName}` };
  }

  async listUsers({ page, limit, q, status }: ListUsersDto) {
    const [data, total] = await this.usersRepository.findMany({
      skip: (page - 1) * limit,
      take: limit,
      q,
      status,
    });
    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async getUser(id: string) {
    const user = await this.usersRepository.findProfileById(id);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  async suspend(adminId: string, targetUserId: string, reason: string) {
    return this.moderate({
      adminId,
      targetUserId,
      reason,
      action: 'USER_SUSPEND',
      from: 'ACTIVE',
      to: 'SUSPENDED',
    });
  }

  async unsuspend(adminId: string, targetUserId: string, reason: string) {
    return this.moderate({
      adminId,
      targetUserId,
      reason,
      action: 'USER_UNSUSPEND',
      from: 'SUSPENDED',
      to: 'ACTIVE',
    });
  }

  private async moderate(
    change: Parameters<UsersRepository['changeStatus']>[0],
  ) {
    const target = await this.getUser(change.targetUserId);
    if (target.id === change.adminId || target.role === 'ADMIN') {
      throw new ForbiddenException('Admin accounts cannot be moderated');
    }
    if (!(await this.usersRepository.changeStatus(change))) {
      throw new ConflictException(`User is not ${change.from.toLowerCase()}`);
    }
    return this.getUser(change.targetUserId);
  }

  // 403 rather than 401: the access token is still valid.
  private async verifyPassword(id: string, password: string) {
    const hash = await this.usersRepository.findPasswordHash(id);
    if (!hash || !(await argon2.verify(hash, password))) {
      throw new ForbiddenException('Incorrect password');
    }
    return hash;
  }
}
