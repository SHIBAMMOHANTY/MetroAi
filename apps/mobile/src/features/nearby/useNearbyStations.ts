import { NearbyStationsResponseSchema, type NearbyStationResultDto } from '@metroai/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { createDefaultApiClient } from '../../services/api-client';
import { bucketCoord, NEARBY_COORD_BUCKET_STEP } from '../../utils/geo';

const client = createDefaultApiClient(15_000);

export interface UseNearbyStationsParams {
  readonly cityCode: string;
  readonly lat: number | null;
  readonly lng: number | null;
  readonly stepFreeOnly?: boolean;
  readonly radiusMeters?: number;
  readonly limit?: number;
  readonly refetchInterval?: number | false;
}

export function useNearbyStations(params: UseNearbyStationsParams) {
  const bucketedLat =
    params.lat !== null ? bucketCoord(params.lat, NEARBY_COORD_BUCKET_STEP) : null;
  const bucketedLng =
    params.lng !== null ? bucketCoord(params.lng, NEARBY_COORD_BUCKET_STEP) : null;
  const radiusMeters = params.radiusMeters ?? 6000;
  const limit = params.limit ?? 10;

  return useQuery<NearbyStationResultDto[]>({
    queryKey: [
      'nearby-stations',
      params.cityCode,
      bucketedLat,
      bucketedLng,
      Boolean(params.stepFreeOnly),
      radiusMeters,
      limit,
    ],
    enabled: Boolean(params.cityCode) && bucketedLat !== null && bucketedLng !== null,
    staleTime: 60 * 1000,
    gcTime: 15 * 60 * 1000,
    placeholderData: keepPreviousData,
    refetchInterval: params.refetchInterval ?? false,
    retry: 2,
    queryFn: async () => {
      if (bucketedLat === null || bucketedLng === null) {
        return [];
      }

      const fetchNearby = async (opts: {
        readonly radius: number;
        readonly stepFree: boolean;
      }): Promise<NearbyStationResultDto[]> => {
        const search = new URLSearchParams({
          lat: String(bucketedLat),
          lng: String(bucketedLng),
          radiusMeters: String(opts.radius),
          limit: String(limit),
        });
        if (opts.stepFree) {
          search.set('stepFreeOnly', 'true');
        }
        const response = await client.request(
          `/v1/cities/${encodeURIComponent(params.cityCode)}/stations/nearby?${search.toString()}`,
          NearbyStationsResponseSchema,
        );
        return response.data;
      };

      const initial = await fetchNearby({
        radius: radiusMeters,
        stepFree: Boolean(params.stepFreeOnly),
      });
      if (initial.length > 0) {
        return initial;
      }

      // Public GTFS feeds (e.g. Delhi NCR, Mumbai) often omit wheelchair_boarding metadata.
      // Fall back to all nearby stations and widen radius up to 10 km before returning empty.
      if (params.stepFreeOnly) {
        const allNearby = await fetchNearby({ radius: radiusMeters, stepFree: false });
        if (allNearby.length > 0) {
          return allNearby;
        }
      }

      if (radiusMeters < 10_000) {
        return fetchNearby({ radius: 10_000, stepFree: false });
      }

      return [];
    },
  });
}
