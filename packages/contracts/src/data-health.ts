import { z } from 'zod';
import { CityCodeSchema, createSuccessEnvelopeSchema } from './common.js';

export const FeedHealthStatusSchema = z.enum(['healthy', 'delayed', 'stale', 'failed', 'disabled']);

export type FeedHealthStatusDto = z.infer<typeof FeedHealthStatusSchema>;

export const PermissionStatusSchema = z.enum([
  'open_license_verified',
  'attribution_required',
  'pending_approval',
  'denied',
  'unverified',
]);

export const CityDataHealthSchema = z.object({
  cityCode: CityCodeSchema,
  displayName: z.string().min(1),
  operatorId: z.string().min(1),
  datasetVersion: z.string().min(1),
  feedHealth: FeedHealthStatusSchema,
  permissionStatus: PermissionStatusSchema,
  stationCount: z.number().int().nonnegative(),
  liveFeedConnected: z.boolean(),
  indoorRoutingVerified: z.boolean(),
  lastCheckedAt: z.string().datetime(),
  knownGaps: z.array(z.string()),
});

export type CityDataHealthDto = z.infer<typeof CityDataHealthSchema>;

export const DataHealthResponseSchema = createSuccessEnvelopeSchema(z.array(CityDataHealthSchema));
export type DataHealthResponse = z.infer<typeof DataHealthResponseSchema>;
