import {
  CityCapabilitiesSchema,
  CityCodeSchema,
  CityOperationalStatusSchema,
  GeoPointSchema,
  StationSummarySchema,
} from '@metroai/contracts';
import type { CityConfig, StationSummary } from '@metroai/domain';
import { z } from 'zod';
import type { CityAdapterRegistry, TransitSegment } from './city-adapter.js';
import { StaticCityTransitAdapter } from './static-city-adapter.js';

const FeedSegmentSchema = z.object({
  lineId: z.string().min(1).max(80),
  fromStationId: z.string().min(1).max(80),
  toStationId: z.string().min(1).max(80),
  estimatedMinutes: z.number().positive(),
  stepFree: z.boolean(),
});

export const CityCatalogFeedEntrySchema = z.object({
  cityCode: CityCodeSchema,
  displayName: z.string().min(1).max(120),
  timezone: z.string().min(1).max(80).default('Asia/Kolkata'),
  locales: z.array(z.string().min(2).max(20)).min(1).default(['en']),
  operatorId: z.string().min(1).max(80),
  datasetVersion: z.string().min(1).max(64),
  operationalStatus: CityOperationalStatusSchema,
  center: GeoPointSchema,
  capabilities: CityCapabilitiesSchema.default({
    liveFeed: false,
    indoorRouting: false,
    ticketing: false,
    crowdIntelligence: false,
  }),
  stations: z.array(StationSummarySchema).max(1000).default([]),
  segments: z.array(FeedSegmentSchema).max(5000).default([]),
});

export const CityCatalogFeedSchema = z.object({
  schemaVersion: z.literal('1.0'),
  publishedAt: z.string().datetime(),
  cities: z.array(CityCatalogFeedEntrySchema).max(200),
});

export type CityCatalogFeed = z.infer<typeof CityCatalogFeedSchema>;

export interface SyncLogger {
  info(obj: Record<string, unknown>, msg: string): void;
  warn(obj: Record<string, unknown>, msg: string): void;
}

/**
 * Validates and applies a versioned city catalog manifest onto the runtime registry.
 * Newly launched cities and status transitions (e.g. under_construction -> operational)
 * become immediately active in `/v1/cities` without redeploying mobile builds.
 */
export function applyCityCatalogFeed(
  registry: CityAdapterRegistry,
  rawPayload: unknown,
): { readonly updatedCities: number } {
  const feed = CityCatalogFeedSchema.parse(rawPayload);

  for (const entry of feed.cities) {
    const config: CityConfig = {
      cityCode: entry.cityCode,
      displayName: entry.displayName,
      timezone: entry.timezone,
      locales: entry.locales,
      operatorId: entry.operatorId,
      datasetVersion: entry.datasetVersion,
      operationalStatus: entry.operationalStatus,
      center: entry.center,
      capabilities: entry.capabilities,
    };

    const stations: StationSummary[] = entry.stations;
    const segments: TransitSegment[] = [];
    for (const seg of entry.segments) {
      if (
        typeof seg.lineId === 'string' &&
        typeof seg.fromStationId === 'string' &&
        typeof seg.toStationId === 'string' &&
        typeof seg.estimatedMinutes === 'number' &&
        typeof seg.stepFree === 'boolean'
      ) {
        segments.push({
          lineId: seg.lineId,
          fromStationId: seg.fromStationId,
          toStationId: seg.toStationId,
          estimatedMinutes: seg.estimatedMinutes,
          stepFree: seg.stepFree,
        });
      }
    }

    registry.register(
      new StaticCityTransitAdapter({
        config,
        stations,
        segments,
        indoorNodes: [],
        indoorEdges: [],
      }),
    );
  }

  return { updatedCities: feed.cities.length };
}

/**
 * Fetches and validates an external verified city catalog feed with strict timeout.
 */
export async function syncCityCatalogFromUrl(
  registry: CityAdapterRegistry,
  feedUrl: string,
  logger?: SyncLogger,
): Promise<boolean> {
  try {
    const response = await fetch(feedUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      logger?.warn({ statusCode: response.status }, 'City catalog feed returned non-OK status');
      return false;
    }

    const json: unknown = await response.json();
    const { updatedCities } = applyCityCatalogFeed(registry, json);
    logger?.info({ updatedCities }, 'Synchronized versioned metro city catalog feed');
    return true;
  } catch (err) {
    logger?.warn(
      { error: err instanceof Error ? err.message : 'Unknown error' },
      'City catalog sync failed; keeping verified baseline catalog',
    );
    return false;
  }
}

/**
 * Starts bounded periodic catalog synchronization when `CITY_CATALOG_FEED_URL` is configured.
 */
export function startCityCatalogAutoSync(
  registry: CityAdapterRegistry,
  options: {
    readonly feedUrl?: string | undefined;
    readonly intervalMs: number;
    readonly logger?: SyncLogger;
  },
): () => void {
  if (!options.feedUrl) {
    return () => undefined;
  }

  const feedUrl = options.feedUrl;
  void syncCityCatalogFromUrl(registry, feedUrl, options.logger);

  const timer = setInterval(() => {
    void syncCityCatalogFromUrl(registry, feedUrl, options.logger);
  }, options.intervalMs);

  timer.unref();

  return () => {
    clearInterval(timer);
  };
}
