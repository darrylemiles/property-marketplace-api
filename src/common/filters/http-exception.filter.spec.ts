import {
  BadRequestException,
  Controller,
  Get,
  InternalServerErrorException,
  Module,
  NotFoundException,
} from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { APP_FILTER } from '@nestjs/core';
import { HttpExceptionFilter } from './http-exception.filter.js';

@Controller()
class ErrorController {
  @Get('missing-resource')
  missingResource() {
    throw new NotFoundException('Property not found');
  }

  @Get('validation')
  validation() {
    throw new BadRequestException({
      message: 'Validation failed',
      errors: [{ path: ['email'], message: 'Invalid email' }],
    });
  }

  @Get('unexpected')
  unexpected() {
    throw new Error('private database details');
  }

  @Get('internal')
  internal() {
    throw new InternalServerErrorException('private database details');
  }
}

@Module({
  controllers: [ErrorController],
  providers: [
    HttpExceptionFilter,
    { provide: APP_FILTER, useExisting: HttpExceptionFilter },
  ],
})
class ErrorModule {}

describe('Global HTTP error responses', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [ErrorModule],
    }).compile();
    app = module.createNestApplication({ logger: false });
    app.setGlobalPrefix('api/v1');
    await app.init();
    app.use(app.get(HttpExceptionFilter).notFound);
  });

  afterAll(async () => {
    await app?.close();
  });

  it.each(['/login', '/api/v1/unknown'])(
    'returns a JSON 404 for %s without leaking query parameters',
    async (path) => {
      const response = await request(app.getHttpServer())
        .post(`${path}?token=secret`)
        .expect(404)
        .expect('Content-Type', /json/);
      expect(response.body).toEqual({
        statusCode: 404,
        message: `Cannot POST ${path}`,
        error: 'Not Found',
        path,
        timestamp: expect.any(String),
      });
      expect(JSON.stringify(response.body)).not.toContain('secret');
    },
  );

  it('preserves application not-found messages', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/missing-resource')
      .expect(404);
    expect(response.body.message).toBe('Property not found');
  });

  it('preserves validation details and HTTP status codes', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/validation')
      .expect(400);
    expect(response.body).toMatchObject({
      statusCode: 400,
      message: 'Validation failed',
      errors: [{ path: ['email'], message: 'Invalid email' }],
      path: '/api/v1/validation',
      timestamp: expect.any(String),
    });
  });

  it.each(['unexpected', 'internal'])(
    'hides sensitive details for %s errors',
    async (route) => {
      const response = await request(app.getHttpServer())
        .get(`/api/v1/${route}`)
        .expect(500);
      expect(response.body).toEqual({
        statusCode: 500,
        message: 'Internal server error',
        path: `/api/v1/${route}`,
        timestamp: expect.any(String),
      });
    },
  );
});
