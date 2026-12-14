import { z } from 'zod';
import {
  CityCodeSchema,
  createSuccessEnvelopeSchema,
  GeoPointSchema,
  ProvenanceSchema,
} from './common.js';

export const NearbyStationsQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radiusMeters: z.coerce.number().int().min(100).max(10_000).default(2000),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  stepFreeOnly: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

export type NearbyStationsQuery = z.infer<typeof NearbyStationsQuerySchema>;

export const StationGateSchema = z.object({
  gateId: z.string().min(1).max(80),
  label: z.string().min(1).max(160),
  stepFree: z.boolean(),
  location: GeoPointSchema.optional(),
});

export type StationGateDto = z.infer<typeof StationGateSchema>;

export const LineBadgeSchema = z.object({
  lineId: z.string().min(1).max(80),
  name: z.string().min(1).max(120),
  colorHex: z.string().max(16).optional(),
});

export type LineBadgeDto = z.infer<typeof LineBadgeSchema>;

export const StationSummarySchema = z.object({
  stationId: z.string().min(1).max(80),
  cityCode: CityCodeSchema,
  name: z.string().min(1).max(160),
  lineIds: z.array(z.string().min(1)).max(20),
  lineBadges: z.array(LineBadgeSchema).max(20).optional(),
  gates: z.array(StationGateSchema).max(40).optional(),
  location: GeoPointSchema,
  stepFreeAccess: z.boolean(),
  hasLifts: z.boolean(),
  hasTactilePaving: z.boolean(),
  datasetVersion: z.string().min(1).max(64),
});

export type StationSummaryDto = z.infer<typeof StationSummarySchema>;

export const SearchStationsQuerySchema = z.object({
  q: z.string().trim().max(80).default(''),
  limit: z.coerce.number().int().min(1).max(500).default(20),
  stepFreeOnly: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

export const SearchStationsResponseSchema = createSuccessEnvelopeSchema(
  z.array(StationSummarySchema),
);
export type SearchStationsResponse = z.infer<typeof SearchStationsResponseSchema>;

export const NearbyStationResultSchema = z.object({
  station: StationSummarySchema,
  distanceMeters: z.number().nonnegative(),
  walkingMinutesEstimate: z.object({
    value: z.number().nonnegative().nullable(),
    provenance: ProvenanceSchema,
  }),
});

export type NearbyStationResultDto = z.infer<typeof NearbyStationResultSchema>;

export const NearbyStationsResponseSchema = createSuccessEnvelopeSchema(
  z.array(NearbyStationResultSchema),
);
export type NearbyStationsResponse = z.infer<typeof NearbyStationsResponseSchema>;

export const PlatformDepartureSchema = z.object({
  lineId: z.string().min(1),
  lineName: z.string().min(1),
  lineColorHex: z.string().max(16).optional(),
  platformLabel: z.string().min(1).max(40),
  towards: z.string().min(1).max(160),
  headwayMinutes: z.number().int().positive(),
  upcomingMinutes: z.array(z.number().int().nonnegative()).max(6),
  upcomingTimes: z.array(z.string()).max(6),
  firstTrainTime: z.string().nullable(),
  lastTrainTime: z.string().nullable(),
  serviceActive: z.boolean(),
  provenance: ProvenanceSchema,
});

export type PlatformDepartureDto = z.infer<typeof PlatformDepartureSchema>;

export const StationScheduleDataSchema = z.object({
  cityCode: CityCodeSchema,
  stationId: z.string().min(1),
  stationName: z.string().min(1),
  currentClock: z.string().min(1),
  platforms: z.array(PlatformDepartureSchema),
  provenance: ProvenanceSchema,
});

export type StationScheduleDataDto = z.infer<typeof StationScheduleDataSchema>;

export const StationScheduleResponseSchema = createSuccessEnvelopeSchema(StationScheduleDataSchema);
export type StationScheduleResponse = z.infer<typeof StationScheduleResponseSchema>;
