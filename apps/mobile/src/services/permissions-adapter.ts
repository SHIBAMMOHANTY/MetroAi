import { detectNearestCity, type GeoPoint, type LocationPermissionState } from '@metroai/domain';
import * as Location from 'expo-location';
import { ONBOARDING_CITY_CATALOG, type CityTileSpec } from '../features/onboarding/city-catalog';
import { requestOsNotificationPermission } from './notifications-service';

export interface PermissionRequestPlan {
  readonly requestLocation: boolean;
  readonly notificationsOptIn: boolean;
  readonly cameraOptIn: boolean;
}

export interface PermissionAdapter {
  requestForegroundLocation(): Promise<LocationPermissionState>;
  getForegroundLocationStatus(): Promise<LocationPermissionState>;
  getCurrentCoords(): Promise<GeoPoint | null>;
}

export const expoPermissionAdapter: PermissionAdapter = {
  async getForegroundLocationStatus(): Promise<LocationPermissionState> {
    try {
      const result = await Location.getForegroundPermissionsAsync();
      if (result.status === 'granted') return 'foreground_only';
      if (result.status === 'denied') return 'denied';
      return 'undetermined';
    } catch {
      return 'undetermined';
    }
  },
  async requestForegroundLocation(): Promise<LocationPermissionState> {
    try {
      const result = await Location.requestForegroundPermissionsAsync();
      if (result.status === 'granted') {
        return 'foreground_only';
      }
      if (result.status === 'denied') {
        return 'denied';
      }
      return 'undetermined';
    } catch {
      return 'undetermined';
    }
  },
  async getCurrentCoords(): Promise<GeoPoint | null> {
    try {
      const lastKnown = await Location.getLastKnownPositionAsync();
      if (lastKnown?.coords) {
        return {
          lat: lastKnown.coords.latitude,
          lng: lastKnown.coords.longitude,
        };
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      return {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      };
    } catch {
      return null;
    }
  },
};

export type DetectCityResult =
  | {
      readonly status: 'detected';
      readonly cityCode: string;
      readonly distanceKm: number;
      readonly coords: GeoPoint;
      readonly permissionState: LocationPermissionState;
    }
  | {
      readonly status: 'permission_denied' | 'outside_coverage' | 'unavailable';
      readonly permissionState: LocationPermissionState;
    };

/**
 * Automatically resolves the nearest supported metro city from the device's
 * foreground location. Requests OS permission only when `requestIfNeeded` is true.
 */
export async function detectCurrentMetroCity(
  options: {
    readonly requestIfNeeded: boolean;
    readonly cities?: readonly CityTileSpec[];
  },
  adapter: PermissionAdapter = expoPermissionAdapter,
): Promise<DetectCityResult> {
  let permissionState = await adapter.getForegroundLocationStatus();

  if (permissionState !== 'foreground_only' && permissionState !== 'precise_granted') {
    if (!options.requestIfNeeded) {
      return { status: 'permission_denied', permissionState };
    }
    permissionState = await adapter.requestForegroundLocation();
  }

  if (permissionState !== 'foreground_only' && permissionState !== 'precise_granted') {
    return { status: 'permission_denied', permissionState };
  }

  const coords = await adapter.getCurrentCoords();
  if (!coords) {
    return { status: 'unavailable', permissionState };
  }

  const candidateCities = (options.cities ?? ONBOARDING_CITY_CATALOG).filter(
    (c) =>
      c.operationalStatus === 'operational' &&
      (Math.abs(c.center.lat) > 0.01 || Math.abs(c.center.lng) > 0.01),
  );

  const match = detectNearestCity(coords, candidateCities);
  if (!match) {
    return { status: 'outside_coverage', permissionState };
  }

  return {
    status: 'detected',
    cityCode: match.cityCode,
    distanceKm: match.distanceKm,
    coords,
    permissionState,
  };
}

/**
 * Applies onboarding permission toggles cleanly without requesting OS permissions
 * unless the passenger explicitly opted in.
 */
export async function applyOnboardingPermissions(
  plan: PermissionRequestPlan,
  adapter: PermissionAdapter = expoPermissionAdapter,
): Promise<{
  readonly locationPermissionState: LocationPermissionState;
  readonly notificationsOptIn: boolean;
  readonly cameraOptIn: boolean;
}> {
  const locationPermissionState = plan.requestLocation
    ? await adapter.requestForegroundLocation()
    : 'undetermined';

  const notificationsOptIn = plan.notificationsOptIn
    ? await requestOsNotificationPermission().then((granted) => granted || plan.notificationsOptIn)
    : false;

  return {
    locationPermissionState,
    notificationsOptIn,
    cameraOptIn: plan.cameraOptIn,
  };
}
