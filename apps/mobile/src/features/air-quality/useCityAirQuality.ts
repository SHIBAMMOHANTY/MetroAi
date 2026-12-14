import {
  AirQualityResponseSchema,
  type AirQualityBandDto,
  type AirQualityDataDto,
} from '@metroai/contracts';
import { classifyUsAqi, createUnavailableValue, type GeoPoint } from '@metroai/domain';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { createDefaultApiClient } from '../../services/api-client';
import { AQI_COORD_BUCKET_STEP, bucketCoords } from '../../utils/geo';

const client = createDefaultApiClient(2500);

const OpenMeteoDirectSchema = z.object({
  current: z.object({
    us_aqi: z.number().nullable().optional(),
    pm2_5: z.number().nullable().optional(),
    pm10: z.number().nullable().optional(),
  }),
});

export interface AqiBadgePalette {
  readonly bg: string;
  readonly text: string;
  readonly accent: string;
}

/**
 * Accessible semantic palette for air-quality bands (always paired with readable label text).
 */
export function getAqiBadgeColors(band: AirQualityBandDto): AqiBadgePalette {
  switch (band) {
    case 'good':
      return { bg: '#DCFCE7', text: '#166534', accent: '#16A34A' };
    case 'moderate':
      return { bg: '#E0F2FE', text: '#075985', accent: '#0284C7' };
    case 'sensitive':
      return { bg: '#FEF3C7', text: '#92400E', accent: '#D97706' };
    case 'unhealthy':
    case 'very_unhealthy':
    case 'hazardous':
      return { bg: '#FEE2E2', text: '#991B1B', accent: '#DC2626' };
    case 'unavailable':
      return { bg: '#F1F5F9', text: '#475569', accent: '#64748B' };
  }
}

function buildUnavailableAirQuality(
  cityCode: string,
  locationUsed: GeoPoint | null,
): AirQualityDataDto {
  const classified = classifyUsAqi(null);
  const unavailable = createUnavailableValue<number>(
    'open-meteo-air-quality',
    new Date().toISOString(),
  );
  return {
    cityCode,
    aqi: null,
    pm25: null,
    pm10: null,
    band: classified.band,
    label: classified.label,
    advisory: classified.advisory,
    locationUsed,
    provenance: unavailable.provenance,
  };
}

async function fetchDirectOpenMeteo(cityCode: string, point: GeoPoint): Promise<AirQualityDataDto> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${point.lat.toFixed(4)}&longitude=${point.lng.toFixed(4)}&current=us_aqi,pm2_5,pm10`;
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      return buildUnavailableAirQuality(cityCode, point);
    }
    const raw: unknown = await response.json();
    const parsed = OpenMeteoDirectSchema.safeParse(raw);
    if (!parsed.success) {
      return buildUnavailableAirQuality(cityCode, point);
    }

    const aqiVal = parsed.data.current.us_aqi ?? null;
    const pm25Val = parsed.data.current.pm2_5 ?? null;
    const pm10Val = parsed.data.current.pm10 ?? null;
    if (aqiVal === null || !Number.isFinite(aqiVal)) {
      return buildUnavailableAirQuality(cityCode, point);
    }

    const aqi = Math.round(aqiVal);
    const pm25 =
      pm25Val !== null && Number.isFinite(pm25Val) ? Math.round(pm25Val * 10) / 10 : null;
    const pm10 =
      pm10Val !== null && Number.isFinite(pm10Val) ? Math.round(pm10Val * 10) / 10 : null;
    const classified = classifyUsAqi(aqi);

    return {
      cityCode,
      aqi,
      pm25,
      pm10,
      band: classified.band,
      label: classified.label,
      advisory: classified.advisory,
      locationUsed: point,
      provenance: {
        confidence: 'estimated',
        source: 'derived_model',
        sourceId: 'open-meteo-air-quality',
        observedAt: new Date().toISOString(),
        staleAfterMs: 900_000,
        notes: 'Estimated atmospheric AQI model from Open-Meteo for station vicinity.',
      },
    };
  } catch {
    return buildUnavailableAirQuality(cityCode, point);
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchCityAirQuality(
  cityCode: string,
  effectivePoint: GeoPoint | null,
): Promise<AirQualityDataDto> {
  const search = new URLSearchParams();
  if (effectivePoint) {
    search.set('lat', String(effectivePoint.lat));
    search.set('lng', String(effectivePoint.lng));
  }
  const querySuffix = search.toString().length > 0 ? `?${search.toString()}` : '';

  try {
    const res = await client.request(
      `/v1/cities/${encodeURIComponent(cityCode)}/air-quality${querySuffix}`,
      AirQualityResponseSchema,
    );
    return res.data;
  } catch {
    if (!effectivePoint) {
      return buildUnavailableAirQuality(cityCode, null);
    }
    return fetchDirectOpenMeteo(cityCode, effectivePoint);
  }
}

/**
 * Fetches live atmospheric AQI + PM readings for the active metro city (or device coordinates).
 * Falls back cleanly to Open-Meteo HTTPS if the local backend API is unreachable on device,
 * and returns explicit unavailable status when offline without inventing numbers.
 */
export function useCityAirQuality(params: {
  readonly cityCode: string;
  readonly coords: GeoPoint | null;
  readonly cityCenter: GeoPoint | null;
}) {
  const effectivePoint = bucketCoords(params.coords ?? params.cityCenter, AQI_COORD_BUCKET_STEP);

  return useQuery<AirQualityDataDto>({
    queryKey: [
      'city-air-quality',
      params.cityCode,
      effectivePoint ? effectivePoint.lat.toFixed(2) : 'none',
      effectivePoint ? effectivePoint.lng.toFixed(2) : 'none',
    ],
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    placeholderData: keepPreviousData,
    retry: 1,
    queryFn: () => fetchCityAirQuality(params.cityCode, effectivePoint),
  });
}
