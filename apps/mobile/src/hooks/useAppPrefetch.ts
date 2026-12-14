import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { getDefaultApiBaseUrl } from '../services/api-client';
import { fetchCityAirQuality } from '../features/air-quality/useCityAirQuality';
import { fetchOperationalCities } from '../features/cities/useCityCatalog';
import { ONBOARDING_CITY_CATALOG } from '../features/onboarding/city-catalog';
import { fetchCityStationDirectory } from '../features/stations/useCityStations';
import { fetchTicketingCapabilities } from '../features/ticketing/useTicketingCapabilities';
import { useSessionStore } from '../state/session-store';
import { AQI_COORD_BUCKET_STEP, bucketCoords } from '../utils/geo';

/**
 * Warms operational cities, full city station directory, atmospheric AQI, and
 * ticketing capabilities in the TanStack Query cache so tab switches and
 * station searches respond instantaneously with zero redundant refetches.
 */
export function useAppPrefetch(): void {
  const queryClient = useQueryClient();
  const selectedCityCode = useSessionStore((s) => s.selectedCityCode);
  const lastKnownCoords = useSessionStore((s) => s.lastKnownCoords);
  const lastWarmAtRef = useRef(0);

  useEffect(() => {
    const warmBackend = () => {
      const now = Date.now();
      if (now - lastWarmAtRef.current < 4 * 60 * 1000) return;
      lastWarmAtRef.current = now;
      const baseUrl = getDefaultApiBaseUrl();
      void fetch(`${baseUrl}/healthz`, { method: 'GET' }).catch(() => undefined);
    };

    warmBackend();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        warmBackend();
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    void queryClient.prefetchQuery({
      queryKey: ['operational-cities'],
      staleTime: 60 * 60 * 1000,
      queryFn: fetchOperationalCities,
    });
  }, [queryClient]);

  useEffect(() => {
    if (!selectedCityCode) return;

    void queryClient.prefetchQuery({
      queryKey: ['city-station-directory', selectedCityCode],
      staleTime: 10 * 60 * 1000,
      queryFn: () => fetchCityStationDirectory(selectedCityCode),
    });

    void queryClient.prefetchQuery({
      queryKey: ['ticketing-capabilities', selectedCityCode],
      staleTime: 15 * 60 * 1000,
      queryFn: () => fetchTicketingCapabilities(selectedCityCode),
    });

    const fallbackCenter =
      ONBOARDING_CITY_CATALOG.find((city) => city.cityCode === selectedCityCode)?.center ?? null;
    const rawPoint = lastKnownCoords
      ? { lat: lastKnownCoords.lat, lng: lastKnownCoords.lng }
      : fallbackCenter;
    const effectivePoint = bucketCoords(rawPoint, AQI_COORD_BUCKET_STEP);

    void queryClient.prefetchQuery({
      queryKey: [
        'city-air-quality',
        selectedCityCode,
        effectivePoint ? effectivePoint.lat.toFixed(2) : 'none',
        effectivePoint ? effectivePoint.lng.toFixed(2) : 'none',
      ],
      staleTime: 10 * 60 * 1000,
      queryFn: () => fetchCityAirQuality(selectedCityCode, effectivePoint),
    });
  }, [queryClient, selectedCityCode, lastKnownCoords]);
}
