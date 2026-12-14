import { CityCodeSchema, IndoorRouteQuerySchema } from '@metroai/contracts';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sendSuccess } from '../../common/http.js';
import type { CityAdapterRegistry } from '../../providers/city-adapter.js';
import { GetIndoorRouteUseCase } from './application/get-indoor-route.use-case.js';

const ParamsSchema = z.object({
  cityCode: CityCodeSchema,
  stationId: z.string().min(1).max(80),
});

export function registerIndoorRoutingModule(
  app: FastifyInstance,
  registry: CityAdapterRegistry,
): void {
  const useCase = new GetIndoorRouteUseCase(registry);

  app.get(
    '/v1/cities/:cityCode/stations/:stationId/indoor-route',
    {
      schema: {
        tags: ['indoor-routing'],
        summary: 'Compute step-by-step 2D indoor navigation across station nodes and edges',
      },
    },
    async (request, reply) => {
      const { cityCode, stationId } = ParamsSchema.parse(request.params);
      const query = IndoorRouteQuerySchema.parse(request.query);

      const route = useCase.execute({
        cityCode,
        stationId,
        fromNodeId: query.fromNodeId,
        toNodeId: query.toNodeId,
        requireStepFree: query.requireStepFree,
      });

      return sendSuccess(reply, request, route);
    },
  );
}
