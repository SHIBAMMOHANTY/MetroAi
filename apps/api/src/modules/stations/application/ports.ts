import type { GeoPoint, StationSummary } from '@metroai/domain';

export interface NearbyStationMatch {
  readonly station: StationSummary;
  readonly distanceMeters: number;
}

export interface StationRepository {
  findNearby(params: {
    cityCode: string;
    datasetVersion: string;
    point: GeoPoint;
    radiusMeters: number;
    limit: number;
    stepFreeOnly?: boolean;
  }): Promise<NearbyStationMatch[]>;
}
