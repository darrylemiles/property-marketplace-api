import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { Logger as PinoLogger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { ZodValidationPipe } from 'nestjs-zod';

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

  await app.listen(port);
  new Logger('Bootstrap').log(
    `API is running on port ${port} in ${mode} mode...`,
  );
}
await bootstrap();
