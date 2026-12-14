import type { ErrorCodeSchema } from '@metroai/contracts';
import type { z } from 'zod';

export type AppErrorCode = z.infer<typeof ErrorCodeSchema>;

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: AppErrorCode;
  public readonly details?: Record<string, unknown>;

  public constructor(
    code: AppErrorCode,
    statusCode: number,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

export function notFoundError(message: string): AppError {
  return new AppError('NOT_FOUND', 404, message);
}

export function validationError(message: string, details?: Record<string, unknown>): AppError {
  return new AppError('VALIDATION_ERROR', 400, message, details);
}

export function providerUnavailableError(message: string): AppError {
  return new AppError('PROVIDER_UNAVAILABLE', 503, message);
}
