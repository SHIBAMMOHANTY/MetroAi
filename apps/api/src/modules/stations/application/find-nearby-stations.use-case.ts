import type { NearbyStationResultDto } from '@metroai/contracts';
import { createEstimatedValue } from '@metroai/domain';
import type { CacheClient } from '../../../cache/redis.js';
import type { CityAdapterRegistry } from '../../../providers/city-adapter.js';
import type { StationRepository } from './ports.js';

export interface FindNearbyStationsInput {
  readonly cityCode: string;
  readonly lat: number;
  readonly lng: number;
  readonly radiusMeters: number;
  readonly limit: number;
  readonly stepFreeOnly?: boolean;
}

const AVERAGE_WALK_METERS_PER_MIN = 75;

export class FindNearbyStationsUseCase {
  public constructor(
    private readonly registry: CityAdapterRegistry,
    private readonly repository: StationRepository,
    private readonly cache: CacheClient | null,
    private readonly cacheTtlSeconds: number,
  ) {}

  public async execute(input: FindNearbyStationsInput): Promise<NearbyStationResultDto[]> {
    const adapter = this.registry.getAdapter(input.cityCode);
    const city = adapter.getConfig();

    // Round coordinates to 3 decimal places (~110m) in cache keys to avoid caching precise location trails.
    const coarseLat = input.lat.toFixed(3);
    const coarseLng = input.lng.toFixed(3);
    const cacheKey = `stations:nearby:${city.cityCode}:${city.datasetVersion}:${coarseLat}:${coarseLng}:${input.radiusMeters}:${input.limit}:${Boolean(input.stepFreeOnly)}`;

    const cached = await this.cache?.getJson<NearbyStationResultDto[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const matches = await this.repository.findNearby({
      cityCode: city.cityCode,
      datasetVersion: city.datasetVersion,
      point: { lat: input.lat, lng: input.lng },
      radiusMeters: input.radiusMeters,
      limit: input.limit,
      ...(input.stepFreeOnly !== undefined ? { stepFreeOnly: input.stepFreeOnly } : {}),
    });

    const observedAt = new Date().toISOString();
    const results: NearbyStationResultDto[] = matches.map((match) => {
      const walkMinutes = Math.max(
        1,
        Math.round(match.distanceMeters / AVERAGE_WALK_METERS_PER_MIN),
      );
      const walkEstimate = createEstimatedValue(
        walkMinutes,
        'derived_model',
        'straight-line-walk-model-v1',
        observedAt,
        300_000,
        'Estimated surface walking time; indoor concourse access time not included.',
      );

      return {
        station: {
          stationId: match.station.stationId,
          cityCode: match.station.cityCode,
          name: match.station.name,
          lineIds: [...match.station.lineIds],
          location: match.station.location,
          stepFreeAccess: match.station.stepFreeAccess,
          hasLifts: match.station.hasLifts,
          hasTactilePaving: match.station.hasTactilePaving,
          datasetVersion: match.station.datasetVersion,
        },
        distanceMeters: match.distanceMeters,
        walkingMinutesEstimate: walkEstimate,
      };
    });

    await this.cache?.setJson(cacheKey, results, this.cacheTtlSeconds);
    return results;
  }
}
