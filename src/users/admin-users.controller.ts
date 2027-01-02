import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { Roles } from '../auth/roles.decorator.js';
import { ListUsersDto, ModerateUserDto } from './dto/users.dto.js';
import { UsersService, type AuthenticatedRequest } from './users.service.js';

@Roles('ADMIN')
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Query() query: ListUsersDto) {
    return this.usersService.listUsers(query);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  async get(@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.usersService.getUser(id) };
  }

  @Post(':id/suspend')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async suspend(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ModerateUserDto,
  ) {
    return {
      data: await this.usersService.suspend(request.user.id, id, dto.reason),
    };
  }

  @Post(':id/unsuspend')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async unsuspend(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ModerateUserDto,
  ) {
    return {
      data: await this.usersService.unsuspend(request.user.id, id, dto.reason),
    };
  }
}
