import { CityCodeSchema } from '@metroai/contracts';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { CacheClient } from '../../cache/redis.js';
import { sendSuccess } from '../../common/http.js';
import type { CityAdapterRegistry } from '../../providers/city-adapter.js';
import { GetAirQualityUseCase } from './application/get-air-quality.use-case.js';

const AirQualityParamsSchema = z.object({
  cityCode: CityCodeSchema,
});

const AirQualityQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
});

export function registerAirQualityModule(
  app: FastifyInstance,
  deps: {
    readonly registry: CityAdapterRegistry;
    readonly cache?: CacheClient | null;
    readonly fetchImpl?: typeof fetch;
  },
): void {
  const useCase = new GetAirQualityUseCase(deps.registry, deps.cache ?? null, deps.fetchImpl);

  app.get(
    '/v1/cities/:cityCode/air-quality',
    {
      schema: {
        tags: ['air-quality'],
        summary: 'Get real-time atmospheric AQI and PM readings for a metro city',
      },
    },
    async (request, reply) => {
      const { cityCode } = AirQualityParamsSchema.parse(request.params);
      const query = AirQualityQuerySchema.parse(request.query);
      const data = await useCase.execute({
        cityCode,
        lat: query.lat,
        lng: query.lng,
      });
      return sendSuccess(reply, request, data);
    },
  );
}
