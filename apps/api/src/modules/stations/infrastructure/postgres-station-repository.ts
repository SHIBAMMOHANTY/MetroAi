import type { GeoPoint } from '@metroai/domain';
import type { DatabaseClient } from '../../../database/pool.js';
import type { NearbyStationMatch, StationRepository } from '../application/ports.js';

interface NearbyStationRow {
  station_id: string;
  city_code: string;
  name: string;
  line_ids: string[];
  lat: number;
  lng: number;
  step_free_access: boolean;
  has_lifts: boolean;
  has_tactile_paving: boolean;
  dataset_version: string;
  distance_meters: number;
}

export class PostgresStationRepository implements StationRepository {
  public constructor(private readonly db: DatabaseClient) {}

  public async findNearby(params: {
    cityCode: string;
    datasetVersion: string;
    point: GeoPoint;
    radiusMeters: number;
    limit: number;
    stepFreeOnly?: boolean;
  }): Promise<NearbyStationMatch[]> {
    const sql = `
      SELECT
        station_id,
        city_code,
        name,
        line_ids,
        ST_Y(location::geometry) AS lat,
        ST_X(location::geometry) AS lng,
        step_free_access,
        has_lifts,
        has_tactile_paving,
        dataset_version,
        ROUND(
          ST_Distance(
            location,
            ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography
          )
        )::int AS distance_meters
      FROM stations
      WHERE city_code = $1
        AND dataset_version = $2
        AND ($6::boolean IS FALSE OR step_free_access = TRUE)
        AND ST_DWithin(
          location,
          ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography,
          $5
        )
      ORDER BY distance_meters ASC
      LIMIT $7
    `;

    const result = await this.db.query<NearbyStationRow>(sql, [
      params.cityCode,
      params.datasetVersion,
      params.point.lng,
      params.point.lat,
      params.radiusMeters,
      Boolean(params.stepFreeOnly),
      params.limit,
    ]);

    return result.rows.map((row) => ({
      station: {
        stationId: row.station_id,
        cityCode: row.city_code,
        name: row.name,
        lineIds: row.line_ids,
        location: { lat: row.lat, lng: row.lng },
        stepFreeAccess: row.step_free_access,
        hasLifts: row.has_lifts,
        hasTactilePaving: row.has_tactile_paving,
        datasetVersion: row.dataset_version,
      },
      distanceMeters: row.distance_meters,
    }));
  }
}
