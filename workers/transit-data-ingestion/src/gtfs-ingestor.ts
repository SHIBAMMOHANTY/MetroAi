import crypto from 'node:crypto';
import type {
  CanonicalLineSummary,
  CityConfig,
  DataSourceMetadata,
  DatasetVersionRecord,
  GeoPoint,
  LineBadgeInfo,
  StationGateInfo,
  StationSummary,
  ValidationDiffSummary,
} from '@metroai/domain';
import { z } from 'zod';
import { parseCsvObjects } from './csv.js';

export interface GtfsStaticFiles {
  readonly agencyTxt?: string;
  readonly stopsTxt: string;
  readonly routesTxt: string;
  readonly tripsTxt: string;
  readonly stopTimesTxt: string;
  readonly transfersTxt?: string;
}

export interface CanonicalRideSegment {
  readonly segmentId: string;
  readonly lineId: string;
  readonly fromStationId: string;
  readonly toStationId: string;
  readonly estimatedMinutes: number;
  readonly stepFree: boolean;
}

export interface ProviderStationMapping {
  readonly cityCode: string;
  readonly sourceId: string;
  readonly providerStationId: string;
  readonly internalStationId: string;
}

export interface LineOperatingWindow {
  readonly firstTrainTime: string;
  readonly lastTrainTime: string;
}

export interface StagedGtfsImport {
  readonly versionRecord: DatasetVersionRecord;
  readonly cityConfig: CityConfig;
  readonly lines: readonly CanonicalLineSummary[];
  readonly operatingWindows: Readonly<Record<string, LineOperatingWindow>>;
  readonly stations: readonly StationSummary[];
  readonly segments: readonly CanonicalRideSegment[];
  readonly providerMappings: readonly ProviderStationMapping[];
}

const GtfsStopSchema = z.object({
  stop_id: z.string().min(1),
  stop_name: z.string().min(1),
  stop_lat: z.coerce.number().min(-90).max(90),
  stop_lon: z.coerce.number().min(-180).max(180),
  wheelchair_boarding: z.string().optional(),
  parent_station: z.string().optional(),
  location_type: z.string().optional(),
});

const GtfsRouteSchema = z.object({
  route_id: z.string().min(1),
  route_short_name: z.string().optional(),
  route_long_name: z.string().optional(),
  route_color: z.string().optional(),
});

const GtfsTripSchema = z.object({
  route_id: z.string().min(1),
  trip_id: z.string().min(1),
});

const GtfsStopTimeSchema = z.object({
  trip_id: z.string().min(1),
  arrival_time: z.string().min(1),
  departure_time: z.string().min(1),
  stop_id: z.string().min(1),
  stop_sequence: z.coerce.number().int().nonnegative(),
});

/**
 * Formats GTFS elapsed seconds since service midnight into readable 12-hour clock label.
 */
function formatGtfsClockLabel(totalSeconds: number): string {
  const wrappedMinutes = Math.floor((totalSeconds % 86_400) / 60);
  const hours24 = Math.floor(wrappedMinutes / 60);
  const mins = wrappedMinutes % 60;
  const suffix = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${String(hours12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${suffix}`;
}
/**
 * Parses GTFS HH:MM:SS timestamps, supporting post-midnight service hours (>= 24:00:00).
 */
export function parseGtfsTimeSeconds(value: string): number | null {
  const match = /^(\d{1,3}):([0-5]\d):([0-5]\d)$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  return hours * 3600 + minutes * 60 + seconds;
}

function normalizeInternalId(cityCode: string, rawProviderId: string): string {
  const slug = rawProviderId
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${cityCode}:${slug || 'entity'}`;
}

function computeStationDiff(
  nextStations: readonly StationSummary[],
  previousStations: readonly StationSummary[],
  rejectedCount: number,
): ValidationDiffSummary {
  const prevMap = new Map(previousStations.map((s) => [s.stationId, s]));
  const nextIds = new Set(nextStations.map((s) => s.stationId));

  let added = 0;
  let changed = 0;
  let unchanged = 0;

  for (const station of nextStations) {
    const prev = prevMap.get(station.stationId);
    if (!prev) {
      added++;
      continue;
    }
    const isSame =
      prev.name === station.name &&
      prev.location.lat === station.location.lat &&
      prev.location.lng === station.location.lng &&
      prev.stepFreeAccess === station.stepFreeAccess &&
      prev.lineIds.join(',') === station.lineIds.join(',');
    if (isSame) {
      unchanged++;
    } else {
      changed++;
    }
  }

  let removed = 0;
  for (const prev of previousStations) {
    if (!nextIds.has(prev.stationId)) {
      removed++;
    }
  }

  return { added, changed, removed, rejected: rejectedCount, unchanged };
}

/**
 * Parses, normalizes, and validates a GTFS Static feed in staging before publication.
 * Enforces coordinate bounds, duplicate ID checks, post-midnight times, and foreign-key integrity.
 */
export function ingestGtfsStaticToStaging(params: {
  readonly files: GtfsStaticFiles;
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
  readonly importedAt?: string;
}): StagedGtfsImport {
  const { files, source, cityMeta, datasetVersion } = params;
  const importedAt = params.importedAt ?? new Date().toISOString();
  const validationErrors: string[] = [];
  let rejected = 0;

  const checksumSha256 = crypto
    .createHash('sha256')
    .update(files.stopsTxt)
    .update('\n')
    .update(files.routesTxt)
    .update('\n')
    .update(files.tripsTxt)
    .update('\n')
    .update(files.stopTimesTxt)
    .digest('hex');

  const stopRows = parseCsvObjects(files.stopsTxt);
  const routeRows = parseCsvObjects(files.routesTxt);
  const tripRows = parseCsvObjects(files.tripsTxt);
  const stopTimeRows = parseCsvObjects(files.stopTimesTxt);

  const rawStops = new Map<string, z.infer<typeof GtfsStopSchema>>();
  for (const row of stopRows) {
    const parsed = GtfsStopSchema.safeParse(row);
    if (!parsed.success) {
      rejected++;
      validationErrors.push(`Invalid stop row: ${parsed.error.issues[0]?.message ?? 'unknown'}`);
      continue;
    }
    if (rawStops.has(parsed.data.stop_id)) {
      rejected++;
      validationErrors.push(`Duplicate stop_id: ${parsed.data.stop_id}`);
      continue;
    }
    rawStops.set(parsed.data.stop_id, parsed.data);
  }

  const lines: CanonicalLineSummary[] = [];
  const lineIdByRouteId = new Map<string, string>();
  const seenRouteIds = new Set<string>();
  for (const row of routeRows) {
    const parsed = GtfsRouteSchema.safeParse(row);
    if (!parsed.success) {
      rejected++;
      validationErrors.push(`Invalid route row: ${parsed.error.issues[0]?.message ?? 'unknown'}`);
      continue;
    }
    if (seenRouteIds.has(parsed.data.route_id)) {
      rejected++;
      validationErrors.push(`Duplicate route_id: ${parsed.data.route_id}`);
      continue;
    }
    seenRouteIds.add(parsed.data.route_id);
    const lineId = normalizeInternalId(cityMeta.cityCode, parsed.data.route_id);
    lineIdByRouteId.set(parsed.data.route_id, lineId);
    const rawColor = parsed.data.route_color?.replace(/^#/, '').trim();
    const colorHex = rawColor && /^[0-9a-fA-F]{6}$/.test(rawColor) ? `#${rawColor}` : '#0A47C2';

    lines.push({
      lineId,
      operatorId: cityMeta.operatorId,
      publicCode: parsed.data.route_short_name || parsed.data.route_id,
      name: parsed.data.route_long_name || parsed.data.route_short_name || parsed.data.route_id,
      colorHex,
    });
  }

  const tripRouteMap = new Map<string, string>();
  for (const row of tripRows) {
    const parsed = GtfsTripSchema.safeParse(row);
    if (!parsed.success) {
      rejected++;
      validationErrors.push(`Invalid trip row`);
      continue;
    }
    if (tripRouteMap.has(parsed.data.trip_id)) {
      rejected++;
      validationErrors.push(`Duplicate trip_id: ${parsed.data.trip_id}`);
      continue;
    }
    if (!lineIdByRouteId.has(parsed.data.route_id)) {
      rejected++;
      validationErrors.push(
        `Trip ${parsed.data.trip_id} references missing route_id ${parsed.data.route_id}`,
      );
      continue;
    }
    tripRouteMap.set(parsed.data.trip_id, parsed.data.route_id);
  }

  const resolveCanonicalStopId = (rawStopId: string): string => {
    const stop = rawStops.get(rawStopId);
    if (stop?.parent_station && rawStops.has(stop.parent_station)) {
      return stop.parent_station;
    }
    return rawStopId;
  };

  const stopTimesByTrip = new Map<string, Array<z.infer<typeof GtfsStopTimeSchema>>>();
  const linesByStopId = new Map<string, Set<string>>();
  const lineSecBounds = new Map<string, { min: number; max: number }>();

  for (const row of stopTimeRows) {
    const parsed = GtfsStopTimeSchema.safeParse(row);
    if (!parsed.success) {
      rejected++;
      validationErrors.push(`Invalid stop_time row`);
      continue;
    }
    const routeId = tripRouteMap.get(parsed.data.trip_id);
    if (!routeId) {
      rejected++;
      validationErrors.push(`stop_time references missing trip_id ${parsed.data.trip_id}`);
      continue;
    }
    if (!rawStops.has(parsed.data.stop_id)) {
      rejected++;
      validationErrors.push(`stop_time references missing stop_id ${parsed.data.stop_id}`);
      continue;
    }
    const arrSec = parseGtfsTimeSeconds(parsed.data.arrival_time);
    const depSec = parseGtfsTimeSeconds(parsed.data.departure_time);
    if (arrSec === null || depSec === null) {
      rejected++;
      validationErrors.push(`Invalid GTFS time in trip ${parsed.data.trip_id}`);
      continue;
    }

    const canonicalStopId = resolveCanonicalStopId(parsed.data.stop_id);
    const lineId = lineIdByRouteId.get(routeId);
    if (lineId) {
      const stopLineSet = linesByStopId.get(canonicalStopId) ?? new Set<string>();
      stopLineSet.add(lineId);
      linesByStopId.set(canonicalStopId, stopLineSet);

      const bounds = lineSecBounds.get(lineId);
      if (!bounds) {
        lineSecBounds.set(lineId, { min: depSec, max: depSec });
      } else {
        if (depSec < bounds.min) bounds.min = depSec;
        if (depSec > bounds.max) bounds.max = depSec;
      }
    }

    const list = stopTimesByTrip.get(parsed.data.trip_id) ?? [];
    list.push({ ...parsed.data, stop_id: canonicalStopId });
    stopTimesByTrip.set(parsed.data.trip_id, list);
  }

  const lineSummaryById = new Map(lines.map((line) => [line.lineId, line]));
  const operatingWindows: Record<string, LineOperatingWindow> = {};
  for (const [lineId, bounds] of lineSecBounds.entries()) {
    operatingWindows[lineId] = {
      firstTrainTime: formatGtfsClockLabel(bounds.min),
      lastTrainTime: formatGtfsClockLabel(bounds.max),
    };
  }

  const gatesByParentStopId = new Map<string, StationGateInfo[]>();
  for (const stop of rawStops.values()) {
    if (stop.location_type === '2' && stop.parent_station && rawStops.has(stop.parent_station)) {
      const list = gatesByParentStopId.get(stop.parent_station) ?? [];
      list.push({
        gateId: normalizeInternalId(cityMeta.cityCode, stop.stop_id),
        label: stop.stop_name,
        stepFree: stop.wheelchair_boarding === '1',
        location: { lat: stop.stop_lat, lng: stop.stop_lon },
      });
      gatesByParentStopId.set(stop.parent_station, list);
    }
  }

  const stations: StationSummary[] = [];
  const providerMappings: ProviderStationMapping[] = [];
  const internalStationIdByProvider = new Map<string, string>();

  for (const stop of rawStops.values()) {
    // Skip entrances/nodes (location_type 2/3) and child platforms merged into parent stations.
    if (stop.location_type === '2' || stop.location_type === '3') {
      continue;
    }
    if (stop.parent_station && rawStops.has(stop.parent_station)) {
      const parentInternalId = normalizeInternalId(cityMeta.cityCode, stop.parent_station);
      internalStationIdByProvider.set(stop.stop_id, parentInternalId);
      providerMappings.push({
        cityCode: cityMeta.cityCode,
        sourceId: source.sourceId,
        providerStationId: stop.stop_id,
        internalStationId: parentInternalId,
      });
      continue;
    }

    const internalId = normalizeInternalId(cityMeta.cityCode, stop.stop_id);
    internalStationIdByProvider.set(stop.stop_id, internalId);
    providerMappings.push({
      cityCode: cityMeta.cityCode,
      sourceId: source.sourceId,
      providerStationId: stop.stop_id,
      internalStationId: internalId,
    });

    const stepFree = stop.wheelchair_boarding === '1';
    const stationLineIds = Array.from(linesByStopId.get(stop.stop_id) ?? []);
    const lineBadges: LineBadgeInfo[] = stationLineIds.map((lineId) => {
      const lineMeta = lineSummaryById.get(lineId);
      return {
        lineId,
        name: lineMeta?.name ?? lineId,
        ...(lineMeta?.colorHex ? { colorHex: lineMeta.colorHex } : {}),
      };
    });
    const gates = gatesByParentStopId.get(stop.stop_id);

    stations.push({
      stationId: internalId,
      cityCode: cityMeta.cityCode,
      name: stop.stop_name,
      lineIds: stationLineIds,
      ...(lineBadges.length > 0 ? { lineBadges } : {}),
      ...(gates && gates.length > 0 ? { gates } : {}),
      location: { lat: stop.stop_lat, lng: stop.stop_lon },
      stepFreeAccess: stepFree,
      hasLifts: stepFree,
      hasTactilePaving: false,
      datasetVersion,
    });
  }

  const stationByInternalId = new Map(stations.map((s) => [s.stationId, s]));
  const segmentMap = new Map<string, CanonicalRideSegment>();
  for (const [tripId, entries] of stopTimesByTrip.entries()) {
    entries.sort((a, b) => a.stop_sequence - b.stop_sequence);
    const routeId = tripRouteMap.get(tripId);
    const lineId = routeId ? lineIdByRouteId.get(routeId) : undefined;
    if (!lineId) continue;

    for (let i = 0; i < entries.length - 1; i++) {
      const fromEntry = entries[i];
      const toEntry = entries[i + 1];
      if (!fromEntry || !toEntry) continue;

      const fromInternal = internalStationIdByProvider.get(fromEntry.stop_id);
      const toInternal = internalStationIdByProvider.get(toEntry.stop_id);
      if (!fromInternal || !toInternal || fromInternal === toInternal) continue;

      const depSec = parseGtfsTimeSeconds(fromEntry.departure_time);
      const arrSec = parseGtfsTimeSeconds(toEntry.arrival_time);
      if (depSec === null || arrSec === null || arrSec < depSec) {
        rejected++;
        validationErrors.push(`Negative travel duration in trip ${tripId}`);
        continue;
      }

      const estimatedMinutes = Math.max(1, Math.round(((arrSec - depSec) / 60) * 10) / 10);
      const segmentKey = `${lineId}:${fromInternal}->${toInternal}`;
      if (!segmentMap.has(segmentKey)) {
        const fromStation = stationByInternalId.get(fromInternal);
        const toStation = stationByInternalId.get(toInternal);
        segmentMap.set(segmentKey, {
          segmentId: segmentKey,
          lineId,
          fromStationId: fromInternal,
          toStationId: toInternal,
          estimatedMinutes,
          stepFree: Boolean(fromStation?.stepFreeAccess && toStation?.stepFreeAccess),
        });
      }
    }
  }

  if (stations.length === 0) {
    validationErrors.push('GTFS feed produced zero valid stations');
  }

  const diff = computeStationDiff(stations, params.previousStations ?? [], rejected);
  const validationStatus = validationErrors.length === 0 ? 'passed' : 'failed';

  const versionRecord: DatasetVersionRecord = {
    cityCode: cityMeta.cityCode,
    sourceId: source.sourceId,
    version: datasetVersion,
    checksumSha256,
    importedAt,
    recordCount: stations.length,
    validationStatus,
    validationErrors,
    diff,
    stations,
  };

  const cityConfig: CityConfig = {
    cityCode: cityMeta.cityCode,
    displayName: cityMeta.displayName,
    timezone: cityMeta.timezone,
    locales: cityMeta.locales,
    operatorId: cityMeta.operatorId,
    datasetVersion,
    operationalStatus: 'operational',
    center: cityMeta.center,
    capabilities: {
      liveFeed: false,
      indoorRouting: false,
      ticketing: false,
      crowdIntelligence: false,
    },
  };

  return {
    versionRecord,
    cityConfig,
    lines,
    operatingWindows,
    stations,
    segments: Array.from(segmentMap.values()),
    providerMappings,
  };
}
