import { Module } from '@nestjs/common';
import { UsersController } from './users.controller.js';
import { AdminUsersController } from './admin-users.controller.js';
import { UsersService } from './users.service.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { UsersRepository } from './repositories/users.repository.js';

@Module({
  imports: [PrismaModule],
  controllers: [UsersController, AdminUsersController],
  providers: [UsersService, UsersRepository],
  exports: [UsersService],
})
export class UsersModule {}
