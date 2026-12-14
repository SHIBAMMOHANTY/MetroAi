import {
  JourneyPlanResponseSchema,
  type JourneyPlanData,
  type JourneyPlanRequest,
} from '@metroai/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createDefaultApiClient } from '../../services/api-client';

const client = createDefaultApiClient(15_000);

export function usePlanJourney(cityCode: string) {
  const queryClient = useQueryClient();

  return useMutation<JourneyPlanData, Error, JourneyPlanRequest>({
    mutationFn: async (payload) => {
      const stepFree = Boolean(payload.requireStepFree);
      const confirmed = Boolean(payload.userConfirmedLocation);

      return queryClient.fetchQuery({
        queryKey: ['journey-plan', cityCode, payload.fromStationId, payload.toStationId, stepFree],
        staleTime: 10 * 60 * 1000,
        gcTime: 30 * 60 * 1000,
        queryFn: async () => {
          const search = new URLSearchParams({
            fromStationId: payload.fromStationId,
            toStationId: payload.toStationId,
            requireStepFree: String(stepFree),
            userConfirmedLocation: String(confirmed),
          });
          const res = await client.request(
            `/v1/cities/${encodeURIComponent(cityCode)}/journeys/plan?${search.toString()}`,
            JourneyPlanResponseSchema,
          );
          return res.data;
        },
      });
    },
  });
}
