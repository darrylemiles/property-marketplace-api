import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import { UsersService } from '../users/users.service.js';
import { LoginDto } from './dto/login.dto.js';

const dummyPasswordHash = argon2.hash(randomBytes(32), {
  type: argon2.argon2id,
});

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async login(dto: LoginDto) {
    const user = await this.usersService.findByEmail(
      dto.email.trim().toLowerCase(),
    );
    // Verify a hash even for unknown accounts to reduce email enumeration by timing.
    const valid = await argon2.verify(
      user?.passwordHash ?? (await dummyPasswordHash),
      dto.password,
    );
    if (!user || !valid || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Invalid email or password');
    }

    const expiresIn = this.config.getOrThrow<number>('JWT_EXPIRES_IN');
    return {
      accessToken: await this.jwtService.signAsync(
        { sub: user.id },
        { expiresIn },
      ),
      tokenType: 'Bearer',
      expiresIn,
    };
  }
}
