import { StationScheduleResponseSchema, type StationScheduleDataDto } from '@metroai/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { createDefaultApiClient } from '../../services/api-client';

const client = createDefaultApiClient(15_000);

export async function fetchStationSchedule(
  cityCode: string,
  stationId: string,
): Promise<StationScheduleDataDto> {
  const response = await client.request(
    `/v1/cities/${encodeURIComponent(cityCode)}/stations/${encodeURIComponent(stationId)}/schedule`,
    StationScheduleResponseSchema,
  );
  return response.data;
}

export function useStationSchedule(cityCode: string, stationId: string | null) {
  return useQuery<StationScheduleDataDto>({
    queryKey: ['station-schedule', cityCode, stationId ?? 'none'],
    enabled: Boolean(cityCode && stationId),
    staleTime: 60 * 1000,
    gcTime: 10 * 60 * 1000,
    placeholderData: keepPreviousData,
    retry: 2,
    queryFn: async () => {
      if (!stationId) {
        throw new Error('No station selected');
      }
      return fetchStationSchedule(cityCode, stationId);
    },
  });
}
