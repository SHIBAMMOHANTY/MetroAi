import type { DataSourceMetadata, GeoPoint, StationSummary } from '@metroai/domain';
import { ingestGtfsStaticToStaging, type StagedGtfsImport } from './gtfs-ingestor.js';
import { extractZipTextFiles } from './zip-reader.js';

export interface GtfsFeedIngestTarget {
  readonly source: DataSourceMetadata;
  readonly cityMeta: {
    readonly cityCode: string;
    readonly displayName: string;
    readonly timezone: string;
    readonly locales: readonly string[];
    readonly operatorId: string;
    readonly center: GeoPoint;
  };
  readonly datasetVersion: string;
  readonly previousStations?: readonly StationSummary[];
}

/**
 * Extracts a GTFS Static `.zip` buffer and validates it in staging.
 */
export function ingestGtfsZipBufferToStaging(
  zipBuffer: Buffer,
  target: GtfsFeedIngestTarget,
): StagedGtfsImport {
  const entries = extractZipTextFiles(zipBuffer);
  const stopsTxt = entries.get('stops.txt');
  const routesTxt = entries.get('routes.txt');
  const tripsTxt = entries.get('trips.txt');
  const stopTimesTxt = entries.get('stop_times.txt');

  if (!stopsTxt || !routesTxt || !tripsTxt || !stopTimesTxt) {
    throw new Error(
      `GTFS ZIP for ${target.cityMeta.cityCode} is missing required files (stops.txt, routes.txt, trips.txt, stop_times.txt).`,
    );
  }

  const agencyTxt = entries.get('agency.txt');
  const transfersTxt = entries.get('transfers.txt');

  return ingestGtfsStaticToStaging({
    files: {
      stopsTxt,
      routesTxt,
      tripsTxt,
      stopTimesTxt,
      ...(agencyTxt !== undefined ? { agencyTxt } : {}),
      ...(transfersTxt !== undefined ? { transfersTxt } : {}),
    },
    source: target.source,
    cityMeta: target.cityMeta,
    datasetVersion: target.datasetVersion,
    ...(target.previousStations !== undefined ? { previousStations: target.previousStations } : {}),
  });
}

/**
 * Fetches an authorized GTFS Static `.zip` archive with strict timeout and stages it.
 */
export async function fetchAndStageGtfsZip(
  url: string,
  target: GtfsFeedIngestTarget,
  fetchImpl: typeof fetch = fetch,
): Promise<StagedGtfsImport> {
  const response = await fetchImpl(url, {
    method: 'GET',
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    throw new Error(`GTFS feed HTTP ${response.status} from ${url}`);
  }
  const arrayBuffer = await response.arrayBuffer();
  return ingestGtfsZipBufferToStaging(Buffer.from(arrayBuffer), target);
}
