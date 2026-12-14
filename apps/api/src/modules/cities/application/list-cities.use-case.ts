import type { CitySummaryDto } from '@metroai/contracts';
import type { CityAdapterRegistry } from '../../../providers/city-adapter.js';

export class ListCitiesUseCase {
  public constructor(private readonly registry: CityAdapterRegistry) {}

  public execute(options?: { readonly includeUpcoming?: boolean }): CitySummaryDto[] {
    const includeUpcoming = options?.includeUpcoming ?? false;

    return this.registry
      .listAdapters()
      .map((adapter) => ({
        config: adapter.getConfig(),
        stationCount: adapter.getStations().length,
      }))
      .filter(({ config }) => includeUpcoming || config.operationalStatus === 'operational')
      .map(({ config, stationCount }) => ({
        cityCode: config.cityCode,
        displayName: config.displayName,
        timezone: config.timezone,
        locales: [...config.locales],
        operatorId: config.operatorId,
        datasetVersion: config.datasetVersion,
        operationalStatus: config.operationalStatus,
        ...(config.center ? { center: config.center } : {}),
        stationCount,
        capabilities: { ...config.capabilities },
      }));
  }
}
