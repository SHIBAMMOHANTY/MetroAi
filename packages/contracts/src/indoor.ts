import { z } from 'zod';
import { createSuccessEnvelopeSchema, ProvenanceSchema } from './common.js';

export const IndoorRouteQuerySchema = z.object({
  fromNodeId: z.string().min(1).max(80),
  toNodeId: z.string().min(1).max(80),
  requireStepFree: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .default('false'),
});

export const IndoorRouteStepSchema = z.object({
  edgeId: z.string().min(1),
  fromNodeId: z.string().min(1),
  toNodeId: z.string().min(1),
  connectorType: z.enum(['gate', 'corridor', 'stairs', 'escalator', 'lift']),
  stepFree: z.boolean(),
  estimatedSeconds: z.number().nonnegative(),
  instruction: z.string().min(1),
});

export const IndoorRouteDataSchema = z.object({
  stationId: z.string().min(1),
  available: z.boolean(),
  fallbackView: z.literal('2d_step_list'),
  totalEstimatedSeconds: z.number().nonnegative(),
  steps: z.array(IndoorRouteStepSchema),
  provenance: ProvenanceSchema,
  unavailableReason: z.string().optional(),
});

export const IndoorRouteResponseSchema = createSuccessEnvelopeSchema(IndoorRouteDataSchema);
export type IndoorRouteResponse = z.infer<typeof IndoorRouteResponseSchema>;
