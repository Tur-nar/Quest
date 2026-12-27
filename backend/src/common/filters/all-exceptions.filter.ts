import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

interface ErrorBody {
  code: string;
  message: string;
  issues?: unknown;
  details?: unknown;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    const error: ErrorBody = {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred.',
    };

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const raw = exception.getResponse();

      if (typeof raw === 'string') {
        error.code = httpStatusToCode(status);
        error.message = raw;
      } else if (raw && typeof raw === 'object') {
        const body = raw as Record<string, unknown>;
        error.code =
          typeof body.code === 'string' ? body.code : httpStatusToCode(status);
        if (typeof body.message === 'string') {
          error.message = body.message;
        } else if (Array.isArray(body.message)) {
          error.message = body.message.join('; ');
        } else {
          error.message = exception.message;
        }
        if (body.issues !== undefined) {
          error.issues = body.issues;
        }
        if (body.details !== undefined) {
          error.details = body.details;
        }
      }
    } else if (exception instanceof Error) {
      this.logger.error(`Unhandled error: ${exception.message}`);
    } else {
      this.logger.error('Unhandled non-Error exception');
    }

    response.status(status).json({
      success: false,
      error,
    });
  }
}

function httpStatusToCode(status: number): string {
  const map: Record<number, string> = {
    400: 'BAD_REQUEST',
    401: 'UNAUTHORIZED',
    403: 'FORBIDDEN',
    404: 'NOT_FOUND',
    409: 'CONFLICT',
    422: 'UNPROCESSABLE_ENTITY',
    429: 'TOO_MANY_REQUESTS',
    503: 'SERVICE_UNAVAILABLE',
  };
  return map[status] ?? 'INTERNAL_SERVER_ERROR';
}
