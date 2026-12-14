import { CityCodeSchema } from '@metroai/contracts';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sendSuccess } from '../../common/http.js';
import type { CityAdapterRegistry } from '../../providers/city-adapter.js';
import { GetDataHealthUseCase } from './application/get-data-health.use-case.js';

const DataHealthQuerySchema = z.object({
  cityCode: CityCodeSchema.optional(),
});

export function registerDataHealthModule(
  app: FastifyInstance,
  registry: CityAdapterRegistry,
): void {
  const useCase = new GetDataHealthUseCase(registry);

  app.get(
    '/v1/data-health',
    {
      schema: {
        tags: ['data-health'],
        summary: 'Report per-city feed health, permission status, dataset version, and known gaps',
      },
    },
    async (request, reply) => {
      const query = DataHealthQuerySchema.parse(request.query);
      const items = useCase.execute(query.cityCode);
      return sendSuccess(reply, request, items);
    },
  );
}
