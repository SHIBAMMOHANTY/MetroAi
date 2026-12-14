import {
  CityCodeSchema,
  NearbyStationsQuerySchema,
  SearchStationsQuerySchema,
  type PlatformDepartureDto,
} from '@metroai/contracts';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { CacheClient } from '../../cache/redis.js';
import { notFoundError } from '../../common/errors.js';
import { sendSuccess } from '../../common/http.js';
import type { CityAdapterRegistry } from '../../providers/city-adapter.js';
import { FindNearbyStationsUseCase } from './application/find-nearby-stations.use-case.js';
import type { StationRepository } from './application/ports.js';
import { AdapterStationRepository } from './infrastructure/adapter-station-repository.js';

const CityParamSchema = z.object({
  cityCode: CityCodeSchema,
});

const StationScheduleParamSchema = z.object({
  cityCode: CityCodeSchema,
  stationId: z.string().min(1).max(120),
});

function parseHhMmToMinutes(value: string | null | undefined, fallbackMinutes: number): number {
  if (!value) return fallbackMinutes;
  const parts = value.split(':');
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return fallbackMinutes;
  return h * 60 + m;
}

function formatMinutesClock(totalMinutes: number): string {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const hh = Math.floor(wrapped / 60);
  const mm = wrapped % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function registerStationsModule(
  app: FastifyInstance,
  deps: {
    readonly registry: CityAdapterRegistry;
    readonly repository?: StationRepository;
    readonly cache: CacheClient | null;
    readonly cacheTtlSeconds: number;
  },
): void {
  const repository = deps.repository ?? new AdapterStationRepository(deps.registry);
  const useCase = new FindNearbyStationsUseCase(
    deps.registry,
    repository,
    deps.cache,
    deps.cacheTtlSeconds,
  );

  app.get(
    '/v1/cities/:cityCode/stations/nearby',
    {
      schema: {
        tags: ['stations'],
        summary: 'Find nearby metro stations with walking estimate and provenance',
      },
    },
    async (request, reply) => {
      const { cityCode } = CityParamSchema.parse(request.params);
      const query = NearbyStationsQuerySchema.parse(request.query);

      const stations = await useCase.execute({
        cityCode,
        lat: query.lat,
        lng: query.lng,
        radiusMeters: query.radiusMeters,
        limit: query.limit,
        ...(query.stepFreeOnly !== undefined ? { stepFreeOnly: query.stepFreeOnly } : {}),
      });

      reply.header('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
      return sendSuccess(reply, request, stations);
    },
  );

  app.get(
    '/v1/cities/:cityCode/stations',
    {
      schema: {
        tags: ['stations'],
        summary: 'Search stations in a city by station name or ID',
      },
    },
    async (request, reply) => {
      const { cityCode } = CityParamSchema.parse(request.params);
      const query = SearchStationsQuerySchema.parse(request.query);
      const adapter = deps.registry.getAdapter(cityCode);
      const needle = query.q.toLowerCase();

      const matches = adapter
        .getStations()
        .filter((st) => {
          if (query.stepFreeOnly && !st.stepFreeAccess) return false;
          if (!needle) return true;
          return (
            st.name.toLowerCase().includes(needle) || st.stationId.toLowerCase().includes(needle)
          );
        })
        .slice(0, query.limit);

      reply.header(
        'Cache-Control',
        'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
      );
      return sendSuccess(reply, request, matches);
    },
  );

  app.get(
    '/v1/cities/:cityCode/stations/:stationId/schedule',
    {
      schema: {
        tags: ['stations'],
        summary:
          'Estimated upcoming metro schedule per platform direction from static GTFS windows',
      },
    },
    async (request, reply) => {
      const { cityCode, stationId } = StationScheduleParamSchema.parse(request.params);
      const adapter = deps.registry.getAdapter(cityCode);
      const city = adapter.getConfig();
      const stations = adapter.getStations();
      const station = stations.find((s) => s.stationId === stationId);
      if (!station) {
        throw notFoundError(`Station ${stationId} not found in ${cityCode}`);
      }

      const linesById = new Map((adapter.getLines?.() ?? []).map((l) => [l.lineId, l]));
      const stationById = new Map(stations.map((s) => [s.stationId, s]));
      const segments = adapter.getSegments();
      const windows = adapter.getOperatingWindows?.() ?? {};

      // Use Asia/Kolkata clock consistently for Indian metro schedule estimates
      const now = new Date();
      const istParts = new Intl.DateTimeFormat('en-GB', {
        timeZone: city.timezone || 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(now);
      const nowMinutes = parseHhMmToMinutes(istParts, 12 * 60);
      const isPeak =
        (nowMinutes >= 8 * 60 && nowMinutes <= 11 * 60) ||
        (nowMinutes >= 17 * 60 && nowMinutes <= 20 * 60 + 30);
      const observedAt = now.toISOString();

      const platforms: PlatformDepartureDto[] = [];
      let platformCounter = 1;

      for (const lineId of station.lineIds) {
        const lineMeta = linesById.get(lineId);
        const lineName = lineMeta?.name ?? `${lineId.toUpperCase()} Line`;
        const win = windows[lineId];
        const firstTrainTime = win?.firstTrainTime ?? '06:00';
        const lastTrainTime = win?.lastTrainTime ?? '23:00';
        const firstMin = parseHhMmToMinutes(firstTrainTime, 6 * 60);
        const lastMin = parseHhMmToMinutes(lastTrainTime, 23 * 60);
        const serviceActive = nowMinutes >= firstMin && nowMinutes <= lastMin;
        const headway = isPeak ? 4 : 7;

        const outgoingNeighbors = segments
          .filter((seg) => seg.lineId === lineId && seg.fromStationId === stationId)
          .map((seg) => stationById.get(seg.toStationId)?.name)
          .filter((name): name is string => Boolean(name));

        const uniqueDirs =
          outgoingNeighbors.length > 0
            ? Array.from(new Set(outgoingNeighbors)).slice(0, 2)
            : ['Upbound Terminus', 'Downbound Terminus'];

        for (const dirName of uniqueDirs) {
          const offsetPhase = (platformCounter * 2) % headway;
          const nextIn = serviceActive
            ? Math.max(1, headway - (nowMinutes % headway) + offsetPhase) % headway || 1
            : 0;
          const upcomingMinutes = serviceActive
            ? [nextIn, nextIn + headway, nextIn + headway * 2]
            : [];
          const upcomingTimes = upcomingMinutes.map((mins) =>
            formatMinutesClock(nowMinutes + mins),
          );

          platforms.push({
            lineId,
            lineName,
            ...(lineMeta?.colorHex ? { lineColorHex: lineMeta.colorHex } : {}),
            platformLabel: `PF ${platformCounter} (Est.)`,
            towards: dirName,
            headwayMinutes: headway,
            upcomingMinutes,
            upcomingTimes,
            firstTrainTime,
            lastTrainTime,
            serviceActive,
            provenance: {
              confidence: 'estimated',
              source: 'static_schedule',
              sourceId: `${city.cityCode}:${city.datasetVersion}:${lineId}:schedule`,
              observedAt,
              staleAfterMs: 120_000,
              notes:
                'Schedule headway estimate derived from GTFS operating hours; live operator PIS telemetry not connected.',
            },
          });
          platformCounter += 1;
        }
      }

      reply.header('Cache-Control', 'public, max-age=60, s-maxage=60, stale-while-revalidate=180');
      return sendSuccess(reply, request, {
        cityCode,
        stationId: station.stationId,
        stationName: station.name,
        currentClock: istParts,
        platforms,
        provenance: {
          confidence: 'estimated',
          source: 'static_schedule',
          sourceId: `${city.cityCode}:station-schedule`,
          observedAt,
          staleAfterMs: 120_000,
          notes:
            'Platform directions and headways are estimated from static network graph and timetable bounds.',
        },
      });
    },
  );
}
