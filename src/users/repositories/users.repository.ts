import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email },
    });
  }

  async createUser(
    data: Pick<
      Prisma.UserCreateInput,
      'email' | 'passwordHash' | 'firstName' | 'lastName'
    >,
  ) {
    return this.prisma.user.create({ data });
  }
}
