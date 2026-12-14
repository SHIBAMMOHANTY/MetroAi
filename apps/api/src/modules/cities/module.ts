import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sendSuccess } from '../../common/http.js';
import type { CityAdapterRegistry } from '../../providers/city-adapter.js';
import { ListCitiesUseCase } from './application/list-cities.use-case.js';

const ListCitiesQuerySchema = z.object({
  includeUpcoming: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

export function registerCitiesModule(app: FastifyInstance, registry: CityAdapterRegistry): void {
  const useCase = new ListCitiesUseCase(registry);

  app.get(
    '/v1/cities',
    {
      schema: {
        tags: ['cities'],
        summary: 'List operational metro cities and dataset capabilities',
      },
    },
    async (request, reply) => {
      const query = ListCitiesQuerySchema.parse(request.query);
      const cities = useCase.execute({
        includeUpcoming: query.includeUpcoming ?? false,
      });
      reply.header(
        'Cache-Control',
        'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
      );
      return sendSuccess(reply, request, cities);
    },
  );
}
