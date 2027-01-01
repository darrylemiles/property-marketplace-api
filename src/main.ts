import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { Logger as PinoLogger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { ZodValidationPipe } from 'nestjs-zod';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.setGlobalPrefix('/api/v1', {
    exclude: ['health']
  })

  app.useLogger(app.get(PinoLogger));

  const config = app.get(ConfigService);
  const port = config.getOrThrow<number>('PORT');
  const mode = config.getOrThrow<string>('NODE_ENV');
  app.use(helmet());
  app.enableCors({
    origin: config.getOrThrow<string[]>('CORS_ORIGINS'),
    exposedHeaders: ['X-Request-ID'],
  });

  app.useGlobalPipes(new ZodValidationPipe());

  await app.init();
  // Nest scopes its default 404 handler to the global prefix.
  app.use(app.get(HttpExceptionFilter).notFound);
  await app.listen(port);
  new Logger('Bootstrap').log(
    `API is running on port ${port} in ${mode} mode...`,
  );
}
await bootstrap();
