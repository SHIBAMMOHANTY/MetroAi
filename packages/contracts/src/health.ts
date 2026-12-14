import { z } from 'zod';

export const DependencyCheckSchema = z.object({
  status: z.enum(['up', 'degraded', 'down', 'not_configured']),
  latencyMs: z.number().nonnegative().optional(),
  message: z.string().max(240).optional(),
});

export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  service: z.string(),
  timestamp: z.string().datetime(),
});

export const ReadinessResponseSchema = z.object({
  status: z.enum(['ready', 'degraded', 'not_ready']),
  service: z.string(),
  timestamp: z.string().datetime(),
  dependencies: z.object({
    postgres: DependencyCheckSchema,
    redis: DependencyCheckSchema,
  }),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
export type ReadinessResponse = z.infer<typeof ReadinessResponseSchema>;
