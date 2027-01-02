import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { Public } from '../auth/public.decorator.js';
import {
  ChangePasswordDto,
  DeactivateDto,
  UpdateProfileDto,
} from './dto/users.dto.js';
import { UsersService, type AuthenticatedRequest } from './users.service.js';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // The global JwtAuthGuard has already loaded the user onto the request.
  @Get('me')
  @Header('Cache-Control', 'no-store')
  getMe(@Req() request: AuthenticatedRequest) {
    return { data: request.user };
  }

  @Patch('me')
  @Header('Cache-Control', 'no-store')
  async updateMe(
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdateProfileDto,
  ) {
    return {
      data: await this.usersService.updateProfile(request.user.id, dto),
    };
  }

  @Post('me/change-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Header('Cache-Control', 'no-store')
  async changePassword(
    @Req() request: AuthenticatedRequest,
    @Body() dto: ChangePasswordDto,
  ) {
    await this.usersService.changePassword(request.user.id, dto);
  }

  @Post('me/deactivate')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Header('Cache-Control', 'no-store')
  async deactivate(
    @Req() request: AuthenticatedRequest,
    @Body() dto: DeactivateDto,
  ) {
    await this.usersService.deactivate(request.user, dto.password);
  }

  // Declared after the `me` routes so that `me` is not read as an ID.
  @Public()
  @Get(':id')
  async getPublicProfile(@Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.usersService.getPublicProfile(id) };
  }
}
