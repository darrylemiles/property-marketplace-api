import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { randomUUID } from 'node:crypto';
import { LoggerModule } from 'nestjs-pino';
import { z } from 'zod';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { JwtAuthGuard } from './auth/jwt-auth.guard.js';
import { RolesGuard } from './auth/roles.guard.js';
import { UsersModule } from './users/users.module.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';

const origin = z.url({ protocol: /^https?$/ }).refine((value) => {
  return value === new URL(value).origin;
}, 'Use an exact HTTP(S) origin without a path');

const environment = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.coerce.number().int().positive().default(900),
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  RATE_LIMIT_REQUESTS: z.coerce.number().int().positive().default(100),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((value) => {
      return value.trim() ? value.split(',').map((entry) => entry.trim()) : [];
    })
    .pipe(z.array(origin)),
});

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: (values) => environment.parse(values),
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          limit: config.getOrThrow<number>('RATE_LIMIT_REQUESTS'),
          ttl: config.getOrThrow<number>('RATE_LIMIT_WINDOW_MS'),
        },
      ],
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        pinoHttp: {
          transport:
            config.get('NODE_ENV') === 'development'
              ? { target: 'pino-pretty' }
              : undefined,
          genReqId: (_request, response) => {
            const id = randomUUID();
            response.setHeader('X-Request-ID', id);
            return id;
          },
          serializers: {
            req: (request) => ({
              id: request.id,
              method: request.method,
              url: request.url?.split('?')[0],
            }),
            res: (response) => ({ statusCode: response.statusCode }),
          },
        },
      }),
    }),
    AuthModule,
    UsersModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    HttpExceptionFilter,
    { provide: APP_FILTER, useExisting: HttpExceptionFilter },
    // Order matters: rate limiting, then token verification, then roles.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
