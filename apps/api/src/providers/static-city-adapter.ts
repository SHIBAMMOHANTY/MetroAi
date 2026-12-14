import type {
  CanonicalLineSummary,
  CityConfig,
  GeoPoint,
  IndoorGraphEdge,
  IndoorGraphNode,
  StationSummary,
} from '@metroai/domain';
import type { LineOperatingWindow } from '@metroai/transit-data-ingestion';
import type { CityDataset, CityTransitAdapter, TransitSegment } from './city-adapter.js';

function haversineMeters(a: GeoPoint, b: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusMeters = 6_371_000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * earthRadiusMeters * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Static city transit adapter backed by a versioned city dataset.
 */
export class StaticCityTransitAdapter implements CityTransitAdapter {
  public readonly cityCode: string;
  private readonly dataset: CityDataset;

  public constructor(dataset: CityDataset) {
    this.cityCode = dataset.config.cityCode;
    this.dataset = dataset;
  }

  public getConfig(): CityConfig {
    return this.dataset.config;
  }

  public getStations(): readonly StationSummary[] {
    return this.dataset.stations;
  }

  public getSegments(): readonly TransitSegment[] {
    return this.dataset.segments;
  }

  public getLines(): readonly CanonicalLineSummary[] {
    return this.dataset.lines ?? [];
  }

  public getOperatingWindows(): Readonly<Record<string, LineOperatingWindow>> {
    return this.dataset.operatingWindows ?? {};
  }

  public getIndoorGraph(stationId: string): {
    nodes: readonly IndoorGraphNode[];
    edges: readonly IndoorGraphEdge[];
  } {
    return {
      nodes: this.dataset.indoorNodes.filter((node) => node.stationId === stationId),
      edges: this.dataset.indoorEdges.filter((edge) =>
        this.dataset.indoorNodes.some(
          (n) =>
            n.stationId === stationId &&
            (n.nodeId === edge.fromNodeId || n.nodeId === edge.toNodeId),
        ),
      ),
    };
  }

  public findNearbyStations(
    point: GeoPoint,
    radiusMeters: number,
    limit: number,
    stepFreeOnly?: boolean,
  ): Array<{ station: StationSummary; distanceMeters: number }> {
    const matches: Array<{ station: StationSummary; distanceMeters: number }> = [];

    for (const station of this.dataset.stations) {
      if (stepFreeOnly && !station.stepFreeAccess) {
        continue;
      }
      const distance = Math.round(haversineMeters(point, station.location));
      if (distance <= radiusMeters) {
        matches.push({ station, distanceMeters: distance });
      }
    }

    matches.sort((a, b) => a.distanceMeters - b.distanceMeters);
    return matches.slice(0, limit);
  }
}
