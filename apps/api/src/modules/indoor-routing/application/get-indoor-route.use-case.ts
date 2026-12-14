import { findIndoorPath } from '@metroai/domain';
import { notFoundError } from '../../../common/errors.js';
import type { CityAdapterRegistry } from '../../../providers/city-adapter.js';

export class GetIndoorRouteUseCase {
  public constructor(private readonly registry: CityAdapterRegistry) {}

  public execute(params: {
    readonly cityCode: string;
    readonly stationId: string;
    readonly fromNodeId: string;
    readonly toNodeId: string;
    readonly requireStepFree: boolean;
  }) {
    const adapter = this.registry.getAdapter(params.cityCode);
    const city = adapter.getConfig();
    const station = adapter.getStations().find((s) => s.stationId === params.stationId);
    if (!station) {
      throw notFoundError(`Station ${params.stationId} not found in city ${params.cityCode}`);
    }

    const graph = adapter.getIndoorGraph(params.stationId);
    const observedAt = new Date().toISOString();

    const route = findIndoorPath(
      graph.nodes,
      graph.edges,
      {
        stationId: params.stationId,
        fromNodeId: params.fromNodeId,
        toNodeId: params.toNodeId,
        requireStepFree: params.requireStepFree,
      },
      {
        confidence: 'verified',
        source: 'static_schedule',
        sourceId: `${city.cityCode}:${city.datasetVersion}:indoor-graph`,
        observedAt,
      },
    );

    return {
      stationId: params.stationId,
      available: route.available,
      fallbackView: '2d_step_list' as const,
      totalEstimatedSeconds: route.totalEstimatedSeconds,
      steps: [...route.steps],
      provenance: route.provenance,
      ...(route.unavailableReason !== undefined
        ? { unavailableReason: route.unavailableReason }
        : {}),
    };
  }
}
