import type { FastifyServerOptions } from 'fastify';
import type { AppConfig } from '../config/env.js';

/**
 * Redacts credentials, tokens, OTPs, payment details, and precise location trails
 * before structured logs are serialized.
 */
export function buildLoggerOptions(config: AppConfig): NonNullable<FastifyServerOptions['logger']> {
  if (config.NODE_ENV === 'test') {
    return false;
  }

  return {
    level: config.LOG_LEVEL,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        '*.password',
        '*.otp',
        '*.accessToken',
        '*.refreshToken',
        '*.paymentToken',
        '*.preciseLocation',
      ],
      censor: '[REDACTED]',
    },
  };
}
