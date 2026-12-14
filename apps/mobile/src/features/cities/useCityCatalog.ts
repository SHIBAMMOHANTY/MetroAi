import { ListCitiesResponseSchema, type CitySummaryDto } from '@metroai/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { createDefaultApiClient } from '../../services/api-client';
import {
  mergeApiCitiesWithFallback,
  ONBOARDING_CITY_CATALOG,
  type CityTileSpec,
} from '../onboarding/city-catalog';

const client = createDefaultApiClient(12_000);

export async function fetchOperationalCities(): Promise<CitySummaryDto[]> {
  const res = await client.request('/v1/cities', ListCitiesResponseSchema);
  return res.data;
}

/**
 * Loads live operational metro cities from the backend (`/v1/cities`) and seamlessly
 * falls back to the built-in operational catalog when offline.
 */
export function useCityCatalog(): {
  readonly cities: readonly CityTileSpec[];
  readonly isLiveSynced: boolean;
} {
  const query = useQuery<CitySummaryDto[]>({
    queryKey: ['operational-cities'],
    staleTime: 60 * 60 * 1000,
    gcTime: 2 * 60 * 60 * 1000,
    placeholderData: keepPreviousData,
    retry: 2,
    queryFn: fetchOperationalCities,
  });

  const cities = useMemo(() => {
    if (!query.data || query.data.length === 0) {
      return ONBOARDING_CITY_CATALOG;
    }
    return mergeApiCitiesWithFallback(query.data, ONBOARDING_CITY_CATALOG);
  }, [query.data]);

  return {
    cities,
    isLiveSynced: Boolean(query.data && query.data.length > 0),
  };
}
