import { z } from 'zod';
import {
  CityCodeSchema,
  createSuccessEnvelopeSchema,
  GeoPointSchema,
  ProvenanceSchema,
} from './common.js';

export const AirQualityBandSchema = z.enum([
  'good',
  'moderate',
  'sensitive',
  'unhealthy',
  'very_unhealthy',
  'hazardous',
  'unavailable',
]);

export type AirQualityBandDto = z.infer<typeof AirQualityBandSchema>;

export const AirQualityDataSchema = z.object({
  cityCode: CityCodeSchema,
  aqi: z.number().nonnegative().nullable(),
  pm25: z.number().nonnegative().nullable(),
  pm10: z.number().nonnegative().nullable(),
  band: AirQualityBandSchema,
  label: z.string().min(1).max(64),
  advisory: z.string().min(1).max(240),
  locationUsed: GeoPointSchema.nullable(),
  provenance: ProvenanceSchema,
});

export type AirQualityDataDto = z.infer<typeof AirQualityDataSchema>;

export const AirQualityResponseSchema = createSuccessEnvelopeSchema(AirQualityDataSchema);
export type AirQualityResponse = z.infer<typeof AirQualityResponseSchema>;
