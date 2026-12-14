import type { CityDataHealthDto, PermissionStatusSchema } from '@metroai/contracts';
import type { z } from 'zod';
import type { CityAdapterRegistry } from '../../../providers/city-adapter.js';

type PermissionStatus = z.infer<typeof PermissionStatusSchema>;

const DOCUMENTED_PORTAL_PERMISSIONS: Readonly<Record<string, PermissionStatus>> = {
  kochi: 'attribution_required',
  'delhi-ncr': 'attribution_required',
  bengaluru: 'attribution_required',
};

export class GetDataHealthUseCase {
  public constructor(private readonly registry: CityAdapterRegistry) {}

  public execute(cityCodeFilter?: string): CityDataHealthDto[] {
    const adapters = cityCodeFilter
      ? [this.registry.getAdapter(cityCodeFilter)]
      : this.registry.listAdapters();

    const nowIso = new Date().toISOString();

    return adapters.map((adapter) => {
      const config = adapter.getConfig();
      const stationCount = adapter.getStations().length;
      const permissionStatus: PermissionStatus =
        DOCUMENTED_PORTAL_PERMISSIONS[config.cityCode] ?? 'pending_approval';

      const knownGaps: string[] = [];
      if (stationCount === 0) {
        knownGaps.push('No static GTFS dataset ingested into active version yet.');
      }
      if (!config.capabilities.liveFeed) {
        knownGaps.push('No authorized live train / GTFS-RT feed connected.');
      }
      if (!config.capabilities.indoorRouting) {
        knownGaps.push('No field-surveyed indoor station geometry published.');
      }
      if (!config.capabilities.ticketing) {
        knownGaps.push('No authorized operator ticketing API connected.');
      }

      const feedHealth =
        stationCount === 0 ? 'disabled' : config.capabilities.liveFeed ? 'healthy' : 'delayed';

      return {
        cityCode: config.cityCode,
        displayName: config.displayName,
        operatorId: config.operatorId,
        datasetVersion: config.datasetVersion,
        feedHealth,
        permissionStatus,
        stationCount,
        liveFeedConnected: config.capabilities.liveFeed,
        indoorRoutingVerified: config.capabilities.indoorRouting,
        lastCheckedAt: nowIso,
        knownGaps,
      };
    });
  }
}
