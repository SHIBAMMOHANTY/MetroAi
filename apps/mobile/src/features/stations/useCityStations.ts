import { SearchStationsResponseSchema, type StationSummaryDto } from '@metroai/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { createDefaultApiClient } from '../../services/api-client';

const client = createDefaultApiClient(18_000);
const DIRECTORY_FETCH_LIMIT = 500;

export async function fetchCityStationDirectory(cityCode: string): Promise<StationSummaryDto[]> {
  const search = new URLSearchParams({
    limit: String(DIRECTORY_FETCH_LIMIT),
  });
  const response = await client.request(
    `/v1/cities/${encodeURIComponent(cityCode)}/stations?${search.toString()}`,
    SearchStationsResponseSchema,
  );
  return response.data;
}

export function filterStationsLocally(
  stations: readonly StationSummaryDto[],
  options: {
    readonly query?: string | undefined;
    readonly stepFreeOnly?: boolean | undefined;
    readonly limit?: number | undefined;
  },
): StationSummaryDto[] {
  const trimmed = (options.query ?? '').trim().toLowerCase();
  const limit = options.limit ?? 20;
  const hasVerifiedStepFree = stations.some((st) => st.stepFreeAccess);
  const enforceStepFree = Boolean(options.stepFreeOnly) && hasVerifiedStepFree;
  const results: StationSummaryDto[] = [];

  for (const station of stations) {
    if (enforceStepFree && !station.stepFreeAccess) {
      continue;
    }
    if (trimmed.length > 0) {
      const nameMatch = station.name.toLowerCase().includes(trimmed);
      const idMatch = station.stationId.toLowerCase().includes(trimmed);
      const lineMatch =
        station.lineIds.some((lineId) => lineId.toLowerCase().includes(trimmed)) ||
        Boolean(station.lineBadges?.some((badge) => badge.name.toLowerCase().includes(trimmed)));
      if (!nameMatch && !idMatch && !lineMatch) {
        continue;
      }
    }
    results.push(station);
    if (results.length >= limit) {
      break;
    }
  }

  return results;
}

export function useCityDirectory(cityCode: string, enabled: boolean = true) {
  return useQuery<StationSummaryDto[]>({
    queryKey: ['city-station-directory', cityCode],
    enabled: Boolean(cityCode) && enabled,
    staleTime: 10 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    placeholderData: keepPreviousData,
    retry: 2,
    queryFn: () => fetchCityStationDirectory(cityCode),
  });
}

/**
 * Serves zero-lag instant in-memory station filtering over the prefetched
 * per-city station directory (`limit=500`), eliminating keystroke API chatter.
 */
export function useCityStations(params: {
  readonly cityCode: string;
  readonly query?: string;
  readonly limit?: number;
  readonly stepFreeOnly?: boolean;
  readonly enabled?: boolean;
}) {
  const directoryQuery = useCityDirectory(params.cityCode, params.enabled ?? true);

  const filteredData = useMemo(() => {
    if (!directoryQuery.data) return undefined;
    return filterStationsLocally(directoryQuery.data, {
      query: params.query,
      stepFreeOnly: params.stepFreeOnly,
      limit: params.limit ?? 25,
    });
  }, [directoryQuery.data, params.query, params.stepFreeOnly, params.limit]);

  return useMemo(
    () => ({
      ...directoryQuery,
      data: filteredData,
    }),
    [directoryQuery, filteredData],
  );
}
