import type { GeoPoint } from '@metroai/domain';
import type { CityAdapterRegistry } from '../../../providers/city-adapter.js';
import type { NearbyStationMatch, StationRepository } from '../application/ports.js';

export class AdapterStationRepository implements StationRepository {
  public constructor(private readonly registry: CityAdapterRegistry) {}

  public async findNearby(params: {
    cityCode: string;
    datasetVersion: string;
    point: GeoPoint;
    radiusMeters: number;
    limit: number;
    stepFreeOnly?: boolean;
  }): Promise<NearbyStationMatch[]> {
    const adapter = this.registry.getAdapter(params.cityCode);
    return adapter.findNearbyStations(
      params.point,
      params.radiusMeters,
      params.limit,
      params.stepFreeOnly,
    );
  }
}
