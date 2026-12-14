import type { AirQualityDataDto } from '@metroai/contracts';
import { classifyUsAqi, createUnavailableValue } from '@metroai/domain';
import { z } from 'zod';
import type { CacheClient } from '../../../cache/redis.js';
import type { CityAdapterRegistry } from '../../../providers/city-adapter.js';

const OpenMeteoAirQualitySchema = z.object({
  current: z.object({
    time: z.string().optional(),
    us_aqi: z.number().nullable().optional(),
    pm2_5: z.number().nullable().optional(),
    pm10: z.number().nullable().optional(),
  }),
});

const AQI_MEMORY_TTL_MS = 900_000;
const AQI_MEMORY_MAX_ENTRIES = 200;

export class GetAirQualityUseCase {
  private readonly memoryCache = new Map<
    string,
    { readonly value: AirQualityDataDto; readonly expiresAt: number }
  >();
  private readonly inFlight = new Map<string, Promise<AirQualityDataDto>>();

  public constructor(
    private readonly registry: CityAdapterRegistry,
    private readonly cache: CacheClient | null = null,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  public async execute(input: {
    readonly cityCode: string;
    readonly lat?: number | undefined;
    readonly lng?: number | undefined;
  }): Promise<AirQualityDataDto> {
    const adapter = this.registry.getAdapter(input.cityCode);
    const config = adapter.getConfig();

    const targetPoint =
      input.lat !== undefined && input.lng !== undefined
        ? { lat: input.lat, lng: input.lng }
        : (config.center ?? null);

    if (!targetPoint) {
      return this.buildUnavailable(input.cityCode, null);
    }

    const cacheKey = `air-quality:${input.cityCode}:${targetPoint.lat.toFixed(2)}:${targetPoint.lng.toFixed(2)}`;
    const now = Date.now();
    const memHit = this.memoryCache.get(cacheKey);
    if (memHit && memHit.expiresAt > now) {
      return memHit.value;
    }

    if (this.cache) {
      const cached = await this.cache.getJson<AirQualityDataDto>(cacheKey);
      if (cached) {
        this.writeMemoryCache(cacheKey, cached, now);
        return cached;
      }
    }

    const existingFlight = this.inFlight.get(cacheKey);
    if (existingFlight) {
      return existingFlight;
    }

    const requestPromise = this.fetchAndCacheAqi(input.cityCode, targetPoint, cacheKey, now);
    this.inFlight.set(cacheKey, requestPromise);
    try {
      return await requestPromise;
    } finally {
      this.inFlight.delete(cacheKey);
    }
  }

  private writeMemoryCache(key: string, value: AirQualityDataDto, now: number): void {
    if (this.memoryCache.size >= AQI_MEMORY_MAX_ENTRIES) {
      const oldestKey = this.memoryCache.keys().next().value;
      if (oldestKey !== undefined) {
        this.memoryCache.delete(oldestKey);
      }
    }
    this.memoryCache.set(key, { value, expiresAt: now + AQI_MEMORY_TTL_MS });
  }

  private async fetchAndCacheAqi(
    cityCode: string,
    targetPoint: { readonly lat: number; readonly lng: number },
    cacheKey: string,
    now: number,
  ): Promise<AirQualityDataDto> {
    try {
      const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${targetPoint.lat.toFixed(4)}&longitude=${targetPoint.lng.toFixed(4)}&current=us_aqi,pm2_5,pm10`;
      const response = await this.fetchImpl(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(4000),
      });

      if (!response.ok) {
        return this.buildUnavailable(cityCode, targetPoint);
      }

      const rawJson: unknown = await response.json();
      const parsed = OpenMeteoAirQualitySchema.safeParse(rawJson);
      if (!parsed.success) {
        return this.buildUnavailable(cityCode, targetPoint);
      }

      const aqiRaw = parsed.data.current.us_aqi ?? null;
      const pm25Raw = parsed.data.current.pm2_5 ?? null;
      const pm10Raw = parsed.data.current.pm10 ?? null;
      const aqi = aqiRaw !== null && Number.isFinite(aqiRaw) ? Math.round(aqiRaw) : null;
      const pm25 =
        pm25Raw !== null && Number.isFinite(pm25Raw) ? Math.round(pm25Raw * 10) / 10 : null;
      const pm10 =
        pm10Raw !== null && Number.isFinite(pm10Raw) ? Math.round(pm10Raw * 10) / 10 : null;

      if (aqi === null) {
        return this.buildUnavailable(cityCode, targetPoint);
      }

      const classification = classifyUsAqi(aqi);
      const observedAt = new Date().toISOString();
      const result: AirQualityDataDto = {
        cityCode,
        aqi,
        pm25,
        pm10,
        band: classification.band,
        label: classification.label,
        advisory: classification.advisory,
        locationUsed: targetPoint,
        provenance: {
          confidence: 'estimated',
          source: 'derived_model',
          sourceId: 'open-meteo-air-quality',
          observedAt,
          staleAfterMs: AQI_MEMORY_TTL_MS,
          notes: 'Estimated atmospheric AQI model from Open-Meteo for station vicinity.',
        },
      };

      this.writeMemoryCache(cacheKey, result, now);
      if (this.cache) {
        await this.cache.setJson(cacheKey, result, 900);
      }

      return result;
    } catch {
      return this.buildUnavailable(cityCode, targetPoint);
    }
  }

  private buildUnavailable(
    cityCode: string,
    locationUsed: { readonly lat: number; readonly lng: number } | null,
  ): AirQualityDataDto {
    const classification = classifyUsAqi(null);
    const unavailable = createUnavailableValue<number>(
      'open-meteo-air-quality',
      new Date().toISOString(),
    );
    return {
      cityCode,
      aqi: null,
      pm25: null,
      pm10: null,
      band: classification.band,
      label: classification.label,
      advisory: classification.advisory,
      locationUsed,
      provenance: unavailable.provenance,
    };
  }
}
