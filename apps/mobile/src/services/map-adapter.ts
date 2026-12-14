import type { GeoPoint } from '@metroai/domain';

export interface MapMarker {
  readonly id: string;
  readonly label: string;
  readonly location: GeoPoint;
}

export interface MapProviderAdapter {
  readonly providerName: string;
  isAvailable(): boolean;
  formatStaticFallbackSummary(markers: readonly MapMarker[]): string[];
}

export const defaultMapAdapter: MapProviderAdapter = {
  providerName: '2d-list-fallback',
  isAvailable() {
    return false;
  },
  formatStaticFallbackSummary(markers) {
    return markers.map(
      (marker) =>
        `${marker.label} (${marker.location.lat.toFixed(4)}, ${marker.location.lng.toFixed(4)})`,
    );
  },
};
