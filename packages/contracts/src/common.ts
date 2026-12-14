import { z } from 'zod';

export const ConfidenceLevelSchema = z.enum([
  'verified',
  'estimated',
  'user_confirmed',
  'unavailable',
]);

export const DataSourceKindSchema = z.enum([
  'operator_feed',
  'static_schedule',
  'device_sensor',
  'user_input',
  'derived_model',
  'unavailable',
]);

export const ProvenanceSchema = z.object({
  confidence: ConfidenceLevelSchema,
  source: DataSourceKindSchema,
  sourceId: z.string().min(1).max(120),
  observedAt: z.string().datetime(),
  expiresAt: z.string().datetime().optional(),
  staleAfterMs: z.number().int().positive().max(86_400_000).optional(),
  notes: z.string().max(500).optional(),
});

export type ProvenanceDto = z.infer<typeof ProvenanceSchema>;

export const GeoPointSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const CityCodeSchema = z
  .string()
  .min(2)
  .max(24)
  .regex(/^[a-z0-9-]+$/, 'City code must be lowercase alphanumeric with optional hyphens');

export const ErrorCodeSchema = z.enum([
  'VALIDATION_ERROR',
  'NOT_FOUND',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'RATE_LIMITED',
  'PROVIDER_UNAVAILABLE',
  'CONFLICT',
  'INTERNAL_ERROR',
]);

export const ErrorEnvelopeSchema = z.object({
  error: z.object({
    code: ErrorCodeSchema,
    message: z.string().min(1).max(500),
    requestId: z.string().min(1),
    details: z.record(z.unknown()).optional(),
  }),
});

export type ErrorEnvelope = z.infer<typeof ErrorEnvelopeSchema>;

export const PaginationMetaSchema = z.object({
  limit: z.number().int().min(1).max(100),
  nextCursor: z.string().nullable(),
});

export const ResponseMetaSchema = z.object({
  requestId: z.string().min(1),
  timestamp: z.string().datetime(),
  pagination: PaginationMetaSchema.optional(),
});

export function createSuccessEnvelopeSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({
    data: dataSchema,
    meta: ResponseMetaSchema,
  });
}
