import { describe, expect, it } from 'vitest';
import {
  CityCodeSchema,
  JourneyPlanRequestSchema,
  NearbyStationsQuerySchema,
  ProvenanceSchema,
} from '../src/index.js';

describe('contracts boundary validation', () => {
  it('validates and coerces nearby stations query bounds', () => {
    const valid = NearbyStationsQuerySchema.parse({
      lat: '28.6139',
      lng: '77.2090',
      radiusMeters: '1500',
      limit: '5',
    });

    expect(valid.lat).toBe(28.6139);
    expect(valid.radiusMeters).toBe(1500);
    expect(valid.limit).toBe(5);

    expect(() =>
      NearbyStationsQuerySchema.parse({
        lat: '95',
        lng: '77.2',
      }),
    ).toThrow();

    expect(() =>
      NearbyStationsQuerySchema.parse({
        lat: '28.6',
        lng: '77.2',
        limit: '500',
      }),
    ).toThrow();
  });

  it('rejects malformed city codes and invalid provenance timestamps', () => {
    expect(CityCodeSchema.safeParse('delhi-ncr').success).toBe(true);
    expect(CityCodeSchema.safeParse('DELHI NCR!').success).toBe(false);

    expect(
      ProvenanceSchema.safeParse({
        confidence: 'estimated',
        source: 'static_schedule',
        sourceId: 'gtfs-v1',
        observedAt: 'not-an-iso-timestamp',
      }).success,
    ).toBe(false);
  });

  it('applies safe defaults on journey plan requests', () => {
    const parsed = JourneyPlanRequestSchema.parse({
      fromStationId: 'st-a',
      toStationId: 'st-b',
    });
    expect(parsed.requireStepFree).toBe(false);
    expect(parsed.userConfirmedLocation).toBe(false);
  });
});
