import type { GeoPoint } from './transit.js';

export interface CityGeoEntry {
  readonly cityCode: string;
  readonly center: GeoPoint;
}

export interface NearestCityMatch {
  readonly cityCode: string;
  readonly distanceKm: number;
}

function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * earthRadiusKm * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Selects the nearest configured metro city within `maxDistanceKm` of `point`.
 * Returns `null` when the passenger is outside all configured city radii so
 * MetroAI never guesses an unrelated city.
 */
export function detectNearestCity(
  point: GeoPoint,
  cities: readonly CityGeoEntry[],
  maxDistanceKm = 120,
): NearestCityMatch | null {
  let best: NearestCityMatch | null = null;

  for (const city of cities) {
    const distanceKm = haversineKm(point, city.center);
    if (distanceKm <= maxDistanceKm && (!best || distanceKm < best.distanceKm)) {
      best = {
        cityCode: city.cityCode,
        distanceKm: Math.round(distanceKm * 10) / 10,
      };
    }
  }

  return best;
}
