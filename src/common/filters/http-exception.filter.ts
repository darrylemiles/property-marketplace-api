import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    this.respond(
      exception,
      context.getRequest<Request>(),
      context.getResponse<Response>(),
    );
  }

  readonly notFound = (request: Request, response: Response) => {
    this.respond(
      new NotFoundException(`Cannot ${request.method} ${request.path}`),
      request,
      response,
    );
  };

  private respond(exception: unknown, request: Request, response: Response) {
    const statusCode =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    if (statusCode >= 500) {
      this.logger.error(
        'HTTP request failed',
        exception instanceof Error ? exception.stack : undefined,
      );
    }
    if (response.headersSent) {
      response.destroy();
      return;
    }
    const path = request.originalUrl.split('?')[0];
    const body =
      exception instanceof HttpException && statusCode < 500
        ? exception.getResponse()
        : { message: 'Internal server error' };
    const details = typeof body === 'string' ? { message: body } : body;
    response.status(statusCode).json({
      ...details,
      ...(exception instanceof NotFoundException &&
      'message' in details &&
      details.message === `Cannot ${request.method} ${request.originalUrl}`
        ? { message: `Cannot ${request.method} ${path}` }
        : {}),
      statusCode,
      path,
      timestamp: new Date().toISOString(),
    });
  }
}
