import type { GeoPoint, StationGateInfo, StationSummary } from '@metroai/domain';
import type { TransitSegment } from '../../../providers/city-adapter.js';

export interface PlannedSegmentStep {
  readonly lineId: string;
  readonly fromStationId: string;
  readonly toStationId: string;
  readonly estimatedMinutes: number;
}

export interface PlannedLegStop {
  readonly stationId: string;
  readonly name: string;
  readonly location: GeoPoint;
  readonly cumulativeMinutes: number;
  readonly estimatedDwellSeconds: number;
  readonly stepFreeAccess: boolean;
  readonly gates?: readonly StationGateInfo[];
}

export interface PlannedLeg {
  readonly mode: 'metro' | 'interchange_walk';
  readonly lineId: string | null;
  readonly fromStationId: string;
  readonly fromStationName: string;
  readonly toStationId: string;
  readonly toStationName: string;
  readonly towards: string | null;
  readonly distanceKm: number;
  readonly stopCount: number;
  readonly estimatedMinutes: number;
  readonly stops: readonly PlannedLegStop[];
}

export interface PlannedRoute {
  readonly legs: readonly PlannedLeg[];
  readonly totalEstimatedMinutes: number;
  readonly interchangeCount: number;
  readonly stepFreeVerified: boolean;
}

const DEFAULT_INTERCHANGE_MINUTES = 3;
const DEFAULT_STOP_DWELL_SECONDS = 25;

function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthKm = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * earthKm * Math.asin(Math.min(1, Math.sqrt(h)));
}

function toLegStop(
  station: StationSummary | undefined,
  fallbackId: string,
  cumulativeMinutes: number,
  dwellSeconds: number,
): PlannedLegStop {
  return {
    stationId: fallbackId,
    name: station?.name ?? fallbackId,
    location: station?.location ?? { lat: 0, lng: 0 },
    cumulativeMinutes: Math.round(cumulativeMinutes * 10) / 10,
    estimatedDwellSeconds: dwellSeconds,
    stepFreeAccess: station?.stepFreeAccess ?? false,
    ...(station?.gates && station.gates.length > 0 ? { gates: station.gates } : {}),
  };
}

function resolveLineTerminus(params: {
  readonly lineId: string;
  readonly prevStationId: string;
  readonly headStationId: string;
  readonly adjacency: ReadonlyMap<string, readonly PlannedSegmentStep[]>;
  readonly stationById: ReadonlyMap<string, StationSummary>;
}): string {
  const visited = new Set<string>([params.prevStationId, params.headStationId]);
  let current = params.headStationId;

  for (let hop = 0; hop < 80; hop++) {
    const nextEdge = (params.adjacency.get(current) ?? []).find(
      (edge) => edge.lineId === params.lineId && !visited.has(edge.toStationId),
    );
    if (!nextEdge) break;
    visited.add(nextEdge.toStationId);
    current = nextEdge.toStationId;
  }

  return params.stationById.get(current)?.name ?? params.headStationId;
}

interface CachedNetworkGraph {
  readonly standardAdjacency: Map<string, PlannedSegmentStep[]>;
  readonly stepFreeAdjacency: Map<string, PlannedSegmentStep[]>;
}

const graphCache = new WeakMap<readonly TransitSegment[], CachedNetworkGraph>();

function getOrBuildGraph(
  stations: readonly StationSummary[],
  segments: readonly TransitSegment[],
): CachedNetworkGraph {
  const existing = graphCache.get(segments);
  if (existing) {
    return existing;
  }

  const stationById = new Map<string, StationSummary>();
  for (const station of stations) {
    stationById.set(station.stationId, station);
  }

  const standardAdjacency = new Map<string, PlannedSegmentStep[]>();
  const stepFreeAdjacency = new Map<string, PlannedSegmentStep[]>();

  const pushEdge = (
    adj: Map<string, PlannedSegmentStep[]>,
    from: string,
    step: PlannedSegmentStep,
  ) => {
    const list = adj.get(from);
    if (list) {
      list.push(step);
    } else {
      adj.set(from, [step]);
    }
  };

  for (const seg of segments) {
    const fromSt = stationById.get(seg.fromStationId);
    const toSt = stationById.get(seg.toStationId);
    if (!fromSt || !toSt) continue;

    const fwd: PlannedSegmentStep = {
      lineId: seg.lineId,
      fromStationId: seg.fromStationId,
      toStationId: seg.toStationId,
      estimatedMinutes: seg.estimatedMinutes,
    };
    const rev: PlannedSegmentStep = {
      lineId: seg.lineId,
      fromStationId: seg.toStationId,
      toStationId: seg.fromStationId,
      estimatedMinutes: seg.estimatedMinutes,
    };

    pushEdge(standardAdjacency, seg.fromStationId, fwd);
    pushEdge(standardAdjacency, seg.toStationId, rev);

    if (seg.stepFree && fromSt.stepFreeAccess && toSt.stepFreeAccess) {
      pushEdge(stepFreeAdjacency, seg.fromStationId, fwd);
      pushEdge(stepFreeAdjacency, seg.toStationId, rev);
    }
  }

  const built: CachedNetworkGraph = { standardAdjacency, stepFreeAdjacency };
  graphCache.set(segments, built);
  return built;
}

interface HeapNode {
  readonly stateKey: string;
  readonly stationId: string;
  readonly lineId: string | null;
  readonly cost: number;
}

class MinHeap {
  private readonly items: HeapNode[] = [];

  public get size(): number {
    return this.items.length;
  }

  public push(node: HeapNode): void {
    this.items.push(node);
    this.bubbleUp(this.items.length - 1);
  }

  public pop(): HeapNode | undefined {
    const top = this.items[0];
    const last = this.items.pop();
    if (this.items.length > 0 && last) {
      this.items[0] = last;
      this.sinkDown(0);
    }
    return top;
  }

  private bubbleUp(idx: number): void {
    let i = idx;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      const cur = this.items[i];
      const par = this.items[parent];
      if (!cur || !par || cur.cost >= par.cost) break;
      this.items[i] = par;
      this.items[parent] = cur;
      i = parent;
    }
  }

  private sinkDown(idx: number): void {
    let i = idx;
    const len = this.items.length;
    while (true) {
      let smallest = i;
      const left = 2 * i + 1;
      const right = 2 * i + 2;
      const cur = this.items[smallest];
      const leftItem = this.items[left];
      const rightItem = this.items[right];
      if (left < len && leftItem && cur && leftItem.cost < cur.cost) {
        smallest = left;
      }
      const smallestItem = this.items[smallest];
      if (right < len && rightItem && smallestItem && rightItem.cost < smallestItem.cost) {
        smallest = right;
      }
      if (smallest === i) break;
      const swapTarget = this.items[smallest];
      const current = this.items[i];
      if (!swapTarget || !current) break;
      this.items[i] = swapTarget;
      this.items[smallest] = current;
      i = smallest;
    }
  }
}

function findSingleObjectiveRoute(params: {
  readonly stationById: ReadonlyMap<string, StationSummary>;
  readonly adjacency: ReadonlyMap<string, readonly PlannedSegmentStep[]>;
  readonly fromStationId: string;
  readonly toStationId: string;
  readonly requireStepFree: boolean;
  readonly interchangePenaltyMinutes: number;
}): PlannedRoute | null {
  const startKey = `${params.fromStationId}@@START`;
  const dist = new Map<string, number>([[startKey, 0]]);
  const prevState = new Map<
    string,
    { readonly prevKey: string; readonly step: PlannedSegmentStep }
  >();
  const heap = new MinHeap();
  heap.push({
    stateKey: startKey,
    stationId: params.fromStationId,
    lineId: null,
    cost: 0,
  });

  let bestDestKey: string | null = null;
  let bestDestCost = Number.POSITIVE_INFINITY;

  while (heap.size > 0) {
    const cur = heap.pop();
    if (!cur) break;
    if (cur.cost > (dist.get(cur.stateKey) ?? Number.POSITIVE_INFINITY)) continue;

    if (cur.stationId === params.toStationId) {
      bestDestKey = cur.stateKey;
      bestDestCost = cur.cost;
      break;
    }

    for (const edge of params.adjacency.get(cur.stationId) ?? []) {
      const switchPenalty =
        cur.lineId !== null && cur.lineId !== edge.lineId ? params.interchangePenaltyMinutes : 0;
      const alt = cur.cost + edge.estimatedMinutes + switchPenalty;
      const nextKey = `${edge.toStationId}@@${edge.lineId}`;

      if (alt < (dist.get(nextKey) ?? Number.POSITIVE_INFINITY)) {
        dist.set(nextKey, alt);
        prevState.set(nextKey, { prevKey: cur.stateKey, step: edge });
        heap.push({
          stateKey: nextKey,
          stationId: edge.toStationId,
          lineId: edge.lineId,
          cost: alt,
        });
      }
    }
  }

  if (!bestDestKey || !Number.isFinite(bestDestCost)) {
    return null;
  }

  const steps: PlannedSegmentStep[] = [];
  let cursor = bestDestKey;
  while (cursor !== startKey) {
    const entry = prevState.get(cursor);
    if (!entry) break;
    steps.push(entry.step);
    cursor = entry.prevKey;
  }
  steps.reverse();

  const legs: PlannedLeg[] = [];
  let interchangeCount = 0;

  for (const step of steps) {
    const fromSt = params.stationById.get(step.fromStationId);
    const toSt = params.stationById.get(step.toStationId);
    const fromName = fromSt?.name ?? step.fromStationId;
    const toName = toSt?.name ?? step.toStationId;
    const stepDistanceKm = fromSt && toSt ? haversineKm(fromSt.location, toSt.location) : 0;
    const lastLeg = legs[legs.length - 1];

    if (lastLeg && lastLeg.mode === 'metro' && lastLeg.lineId === step.lineId) {
      const nextMinutes = lastLeg.estimatedMinutes + step.estimatedMinutes;
      const nextStops = [
        ...lastLeg.stops,
        toLegStop(toSt, step.toStationId, nextMinutes, DEFAULT_STOP_DWELL_SECONDS),
      ];
      legs[legs.length - 1] = {
        ...lastLeg,
        toStationId: step.toStationId,
        toStationName: toName,
        towards: resolveLineTerminus({
          lineId: step.lineId,
          prevStationId: step.fromStationId,
          headStationId: step.toStationId,
          adjacency: params.adjacency,
          stationById: params.stationById,
        }),
        distanceKm: Math.round((lastLeg.distanceKm + stepDistanceKm) * 100) / 100,
        stopCount: lastLeg.stopCount + 1,
        estimatedMinutes: nextMinutes,
        stops: nextStops,
      };
    } else {
      if (lastLeg && lastLeg.mode === 'metro') {
        interchangeCount += 1;
        const walkStop = toLegStop(fromSt, step.fromStationId, 0, 0);
        legs.push({
          mode: 'interchange_walk',
          lineId: null,
          fromStationId: step.fromStationId,
          fromStationName: fromName,
          toStationId: step.fromStationId,
          toStationName: fromName,
          towards: null,
          distanceKm: 0.08,
          stopCount: 0,
          estimatedMinutes: DEFAULT_INTERCHANGE_MINUTES,
          stops: [walkStop],
        });
      }

      const initialStops = [
        toLegStop(fromSt, step.fromStationId, 0, 0),
        toLegStop(toSt, step.toStationId, step.estimatedMinutes, DEFAULT_STOP_DWELL_SECONDS),
      ];

      legs.push({
        mode: 'metro',
        lineId: step.lineId,
        fromStationId: step.fromStationId,
        fromStationName: fromName,
        toStationId: step.toStationId,
        toStationName: toName,
        towards: resolveLineTerminus({
          lineId: step.lineId,
          prevStationId: step.fromStationId,
          headStationId: step.toStationId,
          adjacency: params.adjacency,
          stationById: params.stationById,
        }),
        distanceKm: Math.round(stepDistanceKm * 100) / 100,
        stopCount: 1,
        estimatedMinutes: step.estimatedMinutes,
        stops: initialStops,
      });
    }
  }

  const totalEstimatedMinutes = legs.reduce((sum, leg) => sum + leg.estimatedMinutes, 0);

  return {
    legs,
    totalEstimatedMinutes,
    interchangeCount,
    stepFreeVerified: params.requireStepFree,
  };
}

function routeSignature(route: PlannedRoute): string {
  return route.legs
    .map((leg) => `${leg.mode}:${leg.lineId ?? 'walk'}:${leg.fromStationId}->${leg.toStationId}`)
    .join('|');
}

/**
 * Computes up to two distinct Pareto-useful static routes (fastest vs fewer-changes)
 * using an O((V + E) log V) binary min-heap over cached city adjacency graphs.
 */
export function planStaticTransitRoutes(params: {
  readonly stations: readonly StationSummary[];
  readonly segments: readonly TransitSegment[];
  readonly fromStationId: string;
  readonly toStationId: string;
  readonly requireStepFree: boolean;
}): PlannedRoute[] {
  if (params.fromStationId === params.toStationId) {
    return [];
  }

  const stationById = new Map<string, StationSummary>();
  for (const station of params.stations) {
    stationById.set(station.stationId, station);
  }

  const origin = stationById.get(params.fromStationId);
  const destination = stationById.get(params.toStationId);
  if (!origin || !destination) {
    return [];
  }
  if (params.requireStepFree && (!origin.stepFreeAccess || !destination.stepFreeAccess)) {
    return [];
  }

  const graph = getOrBuildGraph(params.stations, params.segments);
  const adjacency = params.requireStepFree ? graph.stepFreeAdjacency : graph.standardAdjacency;

  const fastest = findSingleObjectiveRoute({
    stationById,
    adjacency,
    fromStationId: params.fromStationId,
    toStationId: params.toStationId,
    requireStepFree: params.requireStepFree,
    interchangePenaltyMinutes: DEFAULT_INTERCHANGE_MINUTES,
  });
  if (!fastest) {
    return [];
  }

  const results: PlannedRoute[] = [fastest];
  const fewerChanges = findSingleObjectiveRoute({
    stationById,
    adjacency,
    fromStationId: params.fromStationId,
    toStationId: params.toStationId,
    requireStepFree: params.requireStepFree,
    interchangePenaltyMinutes: 12,
  });

  if (fewerChanges && routeSignature(fewerChanges) !== routeSignature(fastest)) {
    results.push(fewerChanges);
  }

  return results;
}

export function planStaticTransitRoute(params: {
  readonly stations: readonly StationSummary[];
  readonly segments: readonly TransitSegment[];
  readonly fromStationId: string;
  readonly toStationId: string;
  readonly requireStepFree: boolean;
}): PlannedRoute | null {
  return planStaticTransitRoutes(params)[0] ?? null;
}
