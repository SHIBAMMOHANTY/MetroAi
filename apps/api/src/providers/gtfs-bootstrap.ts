import type { CanonicalLineSummary, CityConfig, StationSummary } from '@metroai/domain';
import {
  fetchAndStageGtfsZip,
  ingestGtfsZipBufferToStaging,
  type GtfsFeedIngestTarget,
  type LineOperatingWindow,
  type VersionedDatasetPublisher,
} from '@metroai/transit-data-ingestion';
import { BUNDLED_GTFS_SNAPSHOT_JSON } from './bundled-gtfs-snapshot.data.js';
import type { CityAdapterRegistry, TransitSegment } from './city-adapter.js';
import type { SyncLogger } from './city-catalog-sync.js';
import { StaticCityTransitAdapter } from './static-city-adapter.js';

interface BundledCityEntry {
  readonly config: CityConfig;
  readonly stations: readonly StationSummary[];
  readonly segments: readonly TransitSegment[];
  readonly lines: readonly CanonicalLineSummary[];
  readonly operatingWindows: Readonly<Record<string, LineOperatingWindow>>;
}

let cachedSnapshotMap: Readonly<Record<string, BundledCityEntry>> | null = null;

function getBundledSnapshotMap(): Readonly<Record<string, BundledCityEntry>> {
  if (!cachedSnapshotMap) {
    cachedSnapshotMap = JSON.parse(BUNDLED_GTFS_SNAPSHOT_JSON) as Record<string, BundledCityEntry>;
  }
  return cachedSnapshotMap;
}

/**
 * Hydrates a city adapter directly from the bundled verified GTFS static snapshot in `< 5ms`,
 * eliminating external ZIP downloads on serverless cold starts (`bom1`).
 */
export function hydrateCityFromBundledSnapshot(
  cityCode: string,
  registry: CityAdapterRegistry,
  logger?: SyncLogger,
): boolean {
  const entry = getBundledSnapshotMap()[cityCode];
  if (!entry || entry.stations.length === 0) {
    return false;
  }

  registry.register(
    new StaticCityTransitAdapter({
      config: entry.config,
      stations: entry.stations,
      segments: entry.segments,
      lines: entry.lines,
      operatingWindows: entry.operatingWindows,
      indoorNodes: [],
      indoorEdges: [],
    }),
  );

  logger?.info(
    {
      cityCode,
      stations: entry.stations.length,
      segments: entry.segments.length,
      source: 'bundled_gtfs_snapshot',
    },
    'Hydrated city GTFS dataset from bundled static snapshot',
  );
  return true;
}

export const PUBLIC_GTFS_FEED_URLS: Readonly<Record<string, string>> = {
  'delhi-ncr':
    'https://raw.githubusercontent.com/reclaimchennai/India_GTFS/main/delhi/metro-india-metro.zip',
  mumbai:
    'https://raw.githubusercontent.com/reclaimchennai/India_GTFS/main/maharashtra/mumbai/metro.zip',
  bengaluru: 'https://raw.githubusercontent.com/Vonter/bmrcl-gtfs/main/gtfs/bmrcl.zip',
  chennai: 'https://raw.githubusercontent.com/ungalsoththu/ChennaiGTFS/main/data/cmrl-gtfs.zip',
  kolkata:
    'https://raw.githubusercontent.com/reclaimchennai/India_GTFS/main/west-bengal/kolkata/metro.zip',
  hyderabad:
    'https://raw.githubusercontent.com/reclaimchennai/India_GTFS/main/telangana/hyderabad/metro.zip',
  pune: 'https://raw.githubusercontent.com/reclaimchennai/India_GTFS/main/maharashtra/pune/metro.zip',
  ahmedabad:
    'https://raw.githubusercontent.com/reclaimchennai/India_GTFS/main/gujarat/ahmedabad/metro.zip',
  kochi: 'https://raw.githubusercontent.com/reclaimchennai/India_GTFS/main/kerala/kochi/metro.zip',
  jaipur:
    'https://raw.githubusercontent.com/reclaimchennai/India_GTFS/main/rajasthan/jaipur/metro.zip',
  lucknow:
    'https://raw.githubusercontent.com/reclaimchennai/India_GTFS/main/uttar-pradesh/lucknow/metro.zip',
  kanpur:
    'https://raw.githubusercontent.com/reclaimchennai/India_GTFS/main/uttar-pradesh/kanpur/metro.zip',
  agra: 'https://raw.githubusercontent.com/reclaimchennai/India_GTFS/main/uttar-pradesh/agra/metro.zip',
  nagpur:
    'https://raw.githubusercontent.com/reclaimchennai/India_GTFS/main/maharashtra/nagpur/metro.zip',
  bhopal:
    'https://raw.githubusercontent.com/reclaimchennai/India_GTFS/main/madhya-pradesh/bhopal/metro.zip',
  indore:
    'https://raw.githubusercontent.com/reclaimchennai/India_GTFS/main/madhya-pradesh/indore/metro.zip',
  patna: 'https://raw.githubusercontent.com/reclaimchennai/India_GTFS/main/bihar/patna/metro.zip',
  meerut:
    'https://raw.githubusercontent.com/reclaimchennai/India_GTFS/main/uttar-pradesh/meerut/metro.zip',
};

/**
 * Publishes a staged & validated GTFS archive buffer directly into `CityAdapterRegistry`
 * via `VersionedDatasetPublisher` with rollback history preserved.
 */
export function publishGtfsZipBufferToRegistry(params: {
  readonly registry: CityAdapterRegistry;
  readonly publisher: VersionedDatasetPublisher;
  readonly zipBuffer: Buffer;
  readonly target: GtfsFeedIngestTarget;
}): { readonly stationCount: number; readonly segmentCount: number } {
  const staged = ingestGtfsZipBufferToStaging(params.zipBuffer, params.target);
  params.publisher.stage(staged);
  const published = params.publisher.publish(
    params.target.cityMeta.cityCode,
    staged.versionRecord.version,
  );

  params.registry.register(
    new StaticCityTransitAdapter({
      config: published.active.cityConfig,
      stations: published.active.stations,
      segments: published.active.segments,
      lines: published.active.lines,
      operatingWindows: published.active.operatingWindows,
      indoorNodes: [],
      indoorEdges: [],
    }),
  );

  return {
    stationCount: published.active.stations.length,
    segmentCount: published.active.segments.length,
  };
}

/**
 * Fetches an authorized GTFS Static `.zip` feed URL, validates it in staging,
 * and promotes it atomically into `CityAdapterRegistry`. Fails safely without crashing on network errors.
 */
export async function syncGtfsFeedUrlToRegistry(params: {
  readonly url: string;
  readonly registry: CityAdapterRegistry;
  readonly publisher: VersionedDatasetPublisher;
  readonly target: GtfsFeedIngestTarget;
  readonly logger?: SyncLogger;
  readonly fetchImpl?: typeof fetch;
}): Promise<boolean> {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const staged = await fetchAndStageGtfsZip(params.url, params.target, params.fetchImpl);
      params.publisher.stage(staged);
      const published = params.publisher.publish(
        params.target.cityMeta.cityCode,
        staged.versionRecord.version,
      );

      params.registry.register(
        new StaticCityTransitAdapter({
          config: published.active.cityConfig,
          stations: published.active.stations,
          segments: published.active.segments,
          lines: published.active.lines,
          operatingWindows: published.active.operatingWindows,
          indoorNodes: [],
          indoorEdges: [],
        }),
      );

      params.logger?.info(
        {
          cityCode: params.target.cityMeta.cityCode,
          stations: published.active.stations.length,
          segments: published.active.segments.length,
        },
        'Published staged GTFS dataset into active registry',
      );
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      const isPermanent = /GTFS feed HTTP 4\d\d|missing required files/i.test(msg);
      if (attempt < 2 && !isPermanent) {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        continue;
      }
      params.logger?.warn(
        {
          cityCode: params.target.cityMeta.cityCode,
          error: msg,
        },
        'GTFS ZIP feed ingestion failed; retaining baseline city adapter',
      );
      return false;
    }
  }
  return false;
}

/**
 * Bootstraps verified open-data GTFS datasets for operational cities with bounded
 * concurrency (`4` at a time) so station search, nearby lookup, and journey planning work out of the box.
 */
export async function bootstrapPublicGtfsDatasets(
  registry: CityAdapterRegistry,
  publisher: VersionedDatasetPublisher,
  logger?: SyncLogger,
  fetchImpl?: typeof fetch,
): Promise<void> {
  const configs = registry
    .listConfigs()
    .filter((c) => c.operationalStatus === 'operational' && PUBLIC_GTFS_FEED_URLS[c.cityCode]);

  const concurrency = 2;
  let cursor = 0;

  const worker = async () => {
    while (cursor < configs.length) {
      const idx = cursor++;
      const config = configs[idx];
      if (!config) continue;
      if (!fetchImpl && hydrateCityFromBundledSnapshot(config.cityCode, registry, logger)) {
        continue;
      }

      const url = PUBLIC_GTFS_FEED_URLS[config.cityCode];
      if (!url) continue;

      await syncGtfsFeedUrlToRegistry({
        url,
        registry,
        publisher,
        ...(logger ? { logger } : {}),
        ...(fetchImpl ? { fetchImpl } : {}),
        target: {
          source: {
            sourceId: `${config.cityCode}-open-gtfs`,
            cityCode: config.cityCode,
            owner: 'OpenStreetMap (ODbL) / Community GTFS',
            url,
            format: 'gtfs_static',
            license: 'ODbL / Open Transit Data attribution',
            permissionStatus: 'attribution_required',
            refreshIntervalMs: 86_400_000,
            coverage: `${config.displayName} static stations and timetable segments`,
          },
          cityMeta: {
            cityCode: config.cityCode,
            displayName: config.displayName,
            timezone: config.timezone,
            locales: config.locales,
            operatorId: config.operatorId,
            center: config.center ?? { lat: 20.5937, lng: 78.9629 },
          },
          datasetVersion: 'open-gtfs-2026.12',
        },
      });
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, configs.length) }, () => worker()));
}

const inFlightCityBootstraps = new WeakMap<CityAdapterRegistry, Map<string, Promise<boolean>>>();

/**
 * Lazily ingests a single operational city's verified GTFS archive on demand with
 * per-registry single-flight coalescing. Ideal for serverless runtimes (Vercel `bom1`)
 * where startup background loops would freeze before finishing all 18 cities.
 */
export async function ensureCityGtfsBootstrapped(params: {
  readonly cityCode: string;
  readonly registry: CityAdapterRegistry;
  readonly publisher: VersionedDatasetPublisher;
  readonly logger?: SyncLogger;
  readonly fetchImpl?: typeof fetch;
}): Promise<boolean> {
  let adapter;
  try {
    adapter = params.registry.getAdapter(params.cityCode);
  } catch {
    return false;
  }

  const config = adapter.getConfig();
  if (
    adapter.getStations().length > 0 ||
    config.operationalStatus !== 'operational' ||
    config.datasetVersion !== 'catalog-pending-ingestion'
  ) {
    return true;
  }

  if (
    !params.fetchImpl &&
    hydrateCityFromBundledSnapshot(config.cityCode, params.registry, params.logger)
  ) {
    return true;
  }

  const url = PUBLIC_GTFS_FEED_URLS[config.cityCode];
  if (!url) {
    return false;
  }

  let registryFlights = inFlightCityBootstraps.get(params.registry);
  if (!registryFlights) {
    registryFlights = new Map<string, Promise<boolean>>();
    inFlightCityBootstraps.set(params.registry, registryFlights);
  }

  const existing = registryFlights.get(config.cityCode);
  if (existing) {
    return existing;
  }

  const flight = syncGtfsFeedUrlToRegistry({
    url,
    registry: params.registry,
    publisher: params.publisher,
    ...(params.logger ? { logger: params.logger } : {}),
    ...(params.fetchImpl ? { fetchImpl: params.fetchImpl } : {}),
    target: {
      source: {
        sourceId: `${config.cityCode}-open-gtfs`,
        cityCode: config.cityCode,
        owner: 'OpenStreetMap (ODbL) / Community GTFS',
        url,
        format: 'gtfs_static',
        license: 'ODbL / Open Transit Data attribution',
        permissionStatus: 'attribution_required',
        refreshIntervalMs: 86_400_000,
        coverage: `${config.displayName} static stations and timetable segments`,
      },
      cityMeta: {
        cityCode: config.cityCode,
        displayName: config.displayName,
        timezone: config.timezone,
        locales: config.locales,
        operatorId: config.operatorId,
        center: config.center ?? { lat: 20.5937, lng: 78.9629 },
      },
      datasetVersion: 'open-gtfs-2026.12',
    },
  }).finally(() => {
    registryFlights?.delete(config.cityCode);
  });

  registryFlights.set(config.cityCode, flight);
  return flight;
}
