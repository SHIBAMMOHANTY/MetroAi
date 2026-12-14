import { z } from 'zod';
import { CityCodeSchema, createSuccessEnvelopeSchema, GeoPointSchema } from './common.js';

export const CityOperationalStatusSchema = z.enum(['operational', 'under_construction', 'planned']);

export type CityOperationalStatusDto = z.infer<typeof CityOperationalStatusSchema>;

export const CityCapabilitiesSchema = z.object({
  liveFeed: z.boolean(),
  indoorRouting: z.boolean(),
  ticketing: z.boolean(),
  crowdIntelligence: z.boolean(),
});

export const CitySummarySchema = z.object({
  cityCode: CityCodeSchema,
  displayName: z.string().min(1).max(120),
  timezone: z.string().min(1).max(80),
  locales: z.array(z.string().min(2).max(20)).min(1),
  operatorId: z.string().min(1).max(80),
  datasetVersion: z.string().min(1).max(64),
  operationalStatus: CityOperationalStatusSchema.default('operational'),
  center: GeoPointSchema.optional(),
  stationCount: z.number().int().nonnegative().default(0),
  capabilities: CityCapabilitiesSchema,
});

export type CitySummaryDto = z.infer<typeof CitySummarySchema>;

export const ListCitiesResponseSchema = createSuccessEnvelopeSchema(z.array(CitySummarySchema));
export type ListCitiesResponse = z.infer<typeof ListCitiesResponseSchema>;
