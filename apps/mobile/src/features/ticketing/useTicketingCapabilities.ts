import {
  TicketingCapabilitiesResponseSchema,
  type TicketingCapabilitiesDataDto,
} from '@metroai/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { createDefaultApiClient } from '../../services/api-client';

const client = createDefaultApiClient(15_000);

export async function fetchTicketingCapabilities(
  cityCode: string,
): Promise<TicketingCapabilitiesDataDto> {
  const response = await client.request(
    `/v1/cities/${encodeURIComponent(cityCode)}/ticketing/capabilities`,
    TicketingCapabilitiesResponseSchema,
  );
  return response.data;
}

export function useTicketingCapabilities(cityCode: string) {
  return useQuery<TicketingCapabilitiesDataDto>({
    queryKey: ['ticketing-capabilities', cityCode],
    enabled: Boolean(cityCode),
    staleTime: 15 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    placeholderData: keepPreviousData,
    retry: 2,
    queryFn: () => fetchTicketingCapabilities(cityCode),
  });
}
