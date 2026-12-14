import type { GeoPoint } from '@metroai/domain';

export const NEARBY_COORD_BUCKET_STEP = 0.0005; // ~55 meters grid
export const AQI_COORD_BUCKET_STEP = 0.01; // ~1.1 km grid

/**
 * Quantizes a geographic coordinate onto a fixed grid step to prevent
 * 1-meter GPS jitter from invalidating TanStack Query caches and triggering
 * redundant backend calls.
 */
export function bucketCoord(value: number, step: number = NEARBY_COORD_BUCKET_STEP): number {
  if (!Number.isFinite(value) || !Number.isFinite(step) || step <= 0) {
    return value;
  }
  const rounded = Math.round(value / step) * step;
  return Number(rounded.toFixed(6));
}

export function bucketCoords(
  point: GeoPoint | null,
  step: number = NEARBY_COORD_BUCKET_STEP,
): GeoPoint | null {
  if (!point) return null;
  return {
    lat: bucketCoord(point.lat, step),
    lng: bucketCoord(point.lng, step),
  };
}
