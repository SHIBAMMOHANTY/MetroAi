import type {
  CanonicalLineSummary,
  CityConfig,
  GeoPoint,
  IndoorGraphEdge,
  IndoorGraphNode,
  StationSummary,
} from '@metroai/domain';
import type { LineOperatingWindow } from '@metroai/transit-data-ingestion';
import { notFoundError } from '../common/errors.js';

export interface TransitSegment {
  readonly lineId: string;
  readonly fromStationId: string;
  readonly toStationId: string;
  readonly estimatedMinutes: number;
  readonly stepFree: boolean;
}

export interface CityDataset {
  readonly config: CityConfig;
  readonly stations: readonly StationSummary[];
  readonly segments: readonly TransitSegment[];
  readonly lines?: readonly CanonicalLineSummary[];
  readonly operatingWindows?: Readonly<Record<string, LineOperatingWindow>>;
  readonly indoorNodes: readonly IndoorGraphNode[];
  readonly indoorEdges: readonly IndoorGraphEdge[];
}

export interface CityTransitAdapter {
  readonly cityCode: string;
  getConfig(): CityConfig;
  getStations(): readonly StationSummary[];
  getSegments(): readonly TransitSegment[];
  getLines?(): readonly CanonicalLineSummary[];
  getOperatingWindows?(): Readonly<Record<string, LineOperatingWindow>>;
  getIndoorGraph(stationId: string): {
    nodes: readonly IndoorGraphNode[];
    edges: readonly IndoorGraphEdge[];
  };
  findNearbyStations(
    point: GeoPoint,
    radiusMeters: number,
    limit: number,
    stepFreeOnly?: boolean,
  ): Array<{ station: StationSummary; distanceMeters: number }>;
}

export class CityAdapterRegistry {
  private readonly adapters = new Map<string, CityTransitAdapter>();

  public register(adapter: CityTransitAdapter): void {
    this.adapters.set(adapter.cityCode, adapter);
  }

  public listConfigs(): CityConfig[] {
    return Array.from(this.adapters.values()).map((adapter) => adapter.getConfig());
  }

  public listAdapters(): CityTransitAdapter[] {
    return Array.from(this.adapters.values());
  }

  public getAdapter(cityCode: string): CityTransitAdapter {
    const adapter = this.adapters.get(cityCode);
    if (!adapter) {
      throw notFoundError(`Unsupported or unconfigured city: ${cityCode}`);
    }
    return adapter;
  }
}
