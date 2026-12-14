import { CityCodeSchema, JourneyPlanRequestSchema } from '@metroai/contracts';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sendSuccess } from '../../common/http.js';
import type { CityAdapterRegistry } from '../../providers/city-adapter.js';
import { PlanJourneyUseCase } from './application/plan-journey.use-case.js';

const CityParamSchema = z.object({
  cityCode: CityCodeSchema,
});

const JourneyPlanQuerySchema = z.object({
  fromStationId: z.string().min(1).max(120),
  toStationId: z.string().min(1).max(120),
  requireStepFree: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .default('false'),
  userConfirmedLocation: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .default('false'),
});

export function registerJourneyPlanningModule(
  app: FastifyInstance,
  registry: CityAdapterRegistry,
): void {
  const useCase = new PlanJourneyUseCase(registry);

  app.get(
    '/v1/cities/:cityCode/journeys/plan',
    {
      schema: {
        tags: ['journeys'],
        summary: 'Edge-cacheable metro journey planner with static schedule fallback',
      },
    },
    async (request, reply) => {
      const { cityCode } = CityParamSchema.parse(request.params);
      const query = JourneyPlanQuerySchema.parse(request.query);
      const result = useCase.execute(cityCode, {
        fromStationId: query.fromStationId,
        toStationId: query.toStationId,
        requireStepFree: query.requireStepFree,
        userConfirmedLocation: query.userConfirmedLocation,
      });
      reply.header(
        'Cache-Control',
        'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
      );
      return sendSuccess(reply, request, result);
    },
  );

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
