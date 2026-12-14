import { z } from 'zod';
import { createSuccessEnvelopeSchema, GeoPointSchema, ProvenanceSchema } from './common.js';
import { StationGateSchema } from './stations.js';

export const JourneyPlanRequestSchema = z.object({
  fromStationId: z.string().min(1).max(80),
  toStationId: z.string().min(1).max(80),
  requireStepFree: z.boolean().default(false),
  departureTime: z.string().datetime().optional(),
  userConfirmedLocation: z.boolean().default(false),
});

export type JourneyPlanRequest = z.infer<typeof JourneyPlanRequestSchema>;

export const JourneyStopDetailSchema = z.object({
  stationId: z.string().min(1),
  name: z.string().min(1),
  location: GeoPointSchema,
  cumulativeMinutes: z.number().nonnegative(),
  estimatedDwellSeconds: z.number().int().nonnegative(),
  stepFreeAccess: z.boolean(),
  gates: z.array(StationGateSchema).max(40).optional(),
});

export type JourneyStopDetailDto = z.infer<typeof JourneyStopDetailSchema>;

export const CoachLoadItemSchema = z.object({
  coachNumber: z.number().int().min(1).max(12),
  positionLabel: z.enum(['front', 'middle', 'rear']),
  relativeLoad: z.enum(['low', 'moderate', 'high', 'unavailable']),
  recommendedForExitOrTransfer: z.boolean(),
});

export type CoachLoadItemDto = z.infer<typeof CoachLoadItemSchema>;

export const CoachGuidanceSchema = z.object({
  coachCount: z.number().int().min(1).max(12),
  recommendedPositions: z.array(z.enum(['front', 'middle', 'rear'])),
  coaches: z.array(CoachLoadItemSchema),
  advisoryNote: z.string().min(1),
  provenance: ProvenanceSchema,
});

export type CoachGuidanceDto = z.infer<typeof CoachGuidanceSchema>;

export const OperatingWindowSchema = z.object({
  firstTrainTime: z.string().nullable(),
  lastTrainTime: z.string().nullable(),
  provenance: ProvenanceSchema,
});

export type OperatingWindowDto = z.infer<typeof OperatingWindowSchema>;

export const JourneyLegSchema = z.object({
  legId: z.string().min(1),
  mode: z.enum(['metro', 'interchange_walk']),
  lineId: z.string().nullable(),
  lineName: z.string().nullable().optional(),
  lineColorHex: z.string().nullable().optional(),
  towards: z.string().nullable().optional(),
  distanceKm: z.number().nonnegative().nullable().optional(),
  fromStationId: z.string().min(1),
  fromStationName: z.string().min(1),
  toStationId: z.string().min(1),
  toStationName: z.string().min(1),
  stopCount: z.number().int().nonnegative(),
  estimatedMinutes: z.number().nonnegative(),
  stops: z.array(JourneyStopDetailSchema).optional(),
  operatingWindow: OperatingWindowSchema.optional(),
  platformAssignment: z.object({
    value: z.string().nullable(),
    provenance: ProvenanceSchema,
  }),
  crowdSummary: z.object({
    level: z.enum(['low', 'moderate', 'high', 'very_high', 'unavailable']),
    isOfficialOperatorFeed: z.boolean(),
    provenance: ProvenanceSchema,
  }),
  coachGuidance: CoachGuidanceSchema.optional(),
});

export type JourneyLegDto = z.infer<typeof JourneyLegSchema>;

export const JourneyOptionSchema = z.object({
  routeId: z.string().min(1),
  totalEstimatedMinutes: z.number().nonnegative(),
  interchangeCount: z.number().int().nonnegative(),
  stepFreeVerified: z.boolean(),
  fallbackMode: z.enum(['none', 'static_schedule_only']),
  requiresPassengerConfirmation: z.boolean(),
  degradedReasons: z.array(z.string()),
  provenance: ProvenanceSchema,
  legs: z.array(JourneyLegSchema).min(1),
});

export type JourneyOptionDto = z.infer<typeof JourneyOptionSchema>;

export const JourneyPlanDataSchema = z.object({
  cityCode: z.string().min(1),
  datasetVersion: z.string().min(1),
  options: z.array(JourneyOptionSchema),
});

export type JourneyPlanData = z.infer<typeof JourneyPlanDataSchema>;

export const JourneyPlanResponseSchema = createSuccessEnvelopeSchema(JourneyPlanDataSchema);
export type JourneyPlanResponse = z.infer<typeof JourneyPlanResponseSchema>;
