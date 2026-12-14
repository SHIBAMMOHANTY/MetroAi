import {
  JourneyPlanResponseSchema,
  type JourneyPlanData,
  type JourneyPlanRequest,
} from '@metroai/contracts';
import { useMutation } from '@tanstack/react-query';
import { createDefaultApiClient } from '../../services/api-client';

const client = createDefaultApiClient(18_000);

export function usePlanJourney(cityCode: string) {
  return useMutation<JourneyPlanData, Error, JourneyPlanRequest>({
    mutationFn: async (payload) => {
      const res = await client.request(
        `/v1/cities/${encodeURIComponent(cityCode)}/journeys/plan`,
        JourneyPlanResponseSchema,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
      return res.data;
    },
  });
}
