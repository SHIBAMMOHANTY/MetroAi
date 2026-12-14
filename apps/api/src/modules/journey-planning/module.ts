import { CityCodeSchema, JourneyPlanRequestSchema } from '@metroai/contracts';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sendSuccess } from '../../common/http.js';
import type { CityAdapterRegistry } from '../../providers/city-adapter.js';
import { PlanJourneyUseCase } from './application/plan-journey.use-case.js';

const CityParamSchema = z.object({
  cityCode: CityCodeSchema,
});

export function registerJourneyPlanningModule(
  app: FastifyInstance,
  registry: CityAdapterRegistry,
): void {
  const useCase = new PlanJourneyUseCase(registry);

  app.post(
    '/v1/cities/:cityCode/journeys/plan',
    {
      schema: {
        tags: ['journeys'],
        summary: 'Plan a metro journey with explicit provenance and graceful static fallback',
      },
    },
    async (request, reply) => {
      const { cityCode } = CityParamSchema.parse(request.params);
      const body = JourneyPlanRequestSchema.parse(request.body);
      const result = useCase.execute(cityCode, body);
      return sendSuccess(reply, request, result);
    },
  );
}
