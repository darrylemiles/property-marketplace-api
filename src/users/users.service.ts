import { Injectable } from '@nestjs/common';
import { UsersRepository } from './repositories/users.repository.js';
import type { Prisma } from '../generated/prisma/client.js';

@Injectable()
export class UsersService {
  constructor(private readonly usersRepository: UsersRepository) {}

  async findByEmail(email: string) {
    return this.usersRepository.findByEmail(email);
  }

  async createUser(
    data: Pick<
      Prisma.UserCreateInput,
      'email' | 'passwordHash' | 'firstName' | 'lastName'
    >,
  ) {
    return this.usersRepository.createUser(data);
  }
}
