import { Injectable } from '@nestjs/common';
import { UsersRepository } from './repositories/users.repository.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepository: UsersRepository
  ) { }

  async findByEmail(email: string) {
    return this.usersRepository.findByEmail(email)
  }
}
