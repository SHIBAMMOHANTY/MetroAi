import type { ProvenanceMetadata, SourcedValue } from './provenance.js';

export interface GeoPoint {
  readonly lat: number;
  readonly lng: number;
}

export type CityOperationalStatus = 'operational' | 'under_construction' | 'planned';

export interface CityCapabilities {
  readonly liveFeed: boolean;
  readonly indoorRouting: boolean;
  readonly ticketing: boolean;
  readonly crowdIntelligence: boolean;
}

export interface CityConfig {
  readonly cityCode: string;
  readonly displayName: string;
  readonly timezone: string;
  readonly locales: readonly string[];
  readonly operatorId: string;
  readonly datasetVersion: string;
  readonly operationalStatus: CityOperationalStatus;
  readonly center?: GeoPoint;
  readonly capabilities: CityCapabilities;
}

export interface StationGateInfo {
  readonly gateId: string;
  readonly label: string;
  readonly stepFree: boolean;
  readonly location?: GeoPoint | undefined;
}

export interface LineBadgeInfo {
  readonly lineId: string;
  readonly name: string;
  readonly colorHex?: string | undefined;
}

export interface StationSummary {
  readonly stationId: string;
  readonly cityCode: string;
  readonly name: string;
  readonly lineIds: readonly string[];
  readonly lineBadges?: readonly LineBadgeInfo[] | undefined;
  readonly gates?: readonly StationGateInfo[] | undefined;
  readonly location: GeoPoint;
  readonly stepFreeAccess: boolean;
  readonly hasLifts: boolean;
  readonly hasTactilePaving: boolean;
  readonly datasetVersion: string;
}

export interface NearbyStation {
  readonly station: StationSummary;
  readonly distanceMeters: number;
  readonly walkingMinutesEstimate: SourcedValue<number>;
}

export type IndoorNodeType =
  | 'platform'
  | 'gate'
  | 'corridor'
  | 'stairs'
  | 'escalator'
  | 'lift'
  | 'concourse'
  | 'entrance_exit';

export interface IndoorGraphNode {
  readonly nodeId: string;
  readonly stationId: string;
  readonly nodeType: IndoorNodeType;
  readonly levelLabel: string;
  readonly label: string;
  readonly accessible: boolean;
}

export interface IndoorGraphEdge {
  readonly edgeId: string;
  readonly fromNodeId: string;
  readonly toNodeId: string;
  readonly connectorType: Exclude<IndoorNodeType, 'platform' | 'concourse' | 'entrance_exit'>;
  readonly bidirectional: boolean;
  readonly stepFree: boolean;
  readonly outOfService: boolean;
  readonly estimatedSeconds: number;
  readonly instruction: string;
}

export interface IndoorRouteRequest {
  readonly stationId: string;
  readonly fromNodeId: string;
  readonly toNodeId: string;
  readonly requireStepFree: boolean;
}

export interface IndoorRouteStep {
  readonly edgeId: string;
  readonly fromNodeId: string;
  readonly toNodeId: string;
  readonly connectorType: IndoorGraphEdge['connectorType'];
  readonly stepFree: boolean;
  readonly estimatedSeconds: number;
  readonly instruction: string;
}

export interface IndoorRouteResult {
  readonly available: boolean;
  readonly steps: readonly IndoorRouteStep[];
  readonly totalEstimatedSeconds: number;
  readonly provenance: ProvenanceMetadata;
  readonly unavailableReason?: string;
}

/**
 * Computes a deterministic shortest indoor path over verified station nodes and edges.
 * Never fabricates geometry: if nodes/edges are missing or no accessible path exists,
 * returns `available: false` with an explicit reason and `unavailable` provenance.
 */
export function findIndoorPath(
  nodes: readonly IndoorGraphNode[],
  edges: readonly IndoorGraphEdge[],
  request: IndoorRouteRequest,
  provenance: ProvenanceMetadata,
): IndoorRouteResult {
  const nodeMap = new Map<string, IndoorGraphNode>();
  for (const node of nodes) {
    if (node.stationId === request.stationId) {
      nodeMap.set(node.nodeId, node);
    }
  }

  if (!nodeMap.has(request.fromNodeId) || !nodeMap.has(request.toNodeId)) {
    return {
      available: false,
      steps: [],
      totalEstimatedSeconds: 0,
      provenance: {
        ...provenance,
        confidence: 'unavailable',
      },
      unavailableReason: 'Origin or destination station node is missing from indoor graph.',
    };
  }

  if (request.fromNodeId === request.toNodeId) {
    return {
      available: true,
      steps: [],
      totalEstimatedSeconds: 0,
      provenance,
    };
  }

  const adjacency = new Map<string, IndoorRouteStep[]>();
  const addStep = (from: string, step: IndoorRouteStep) => {
    const existing = adjacency.get(from);
    if (existing) {
      existing.push(step);
    } else {
      adjacency.set(from, [step]);
    }
  };

  for (const edge of edges) {
    if (edge.outOfService) continue;
    if (request.requireStepFree && !edge.stepFree) continue;
    if (!nodeMap.has(edge.fromNodeId) || !nodeMap.has(edge.toNodeId)) continue;

    const forwardNode = nodeMap.get(edge.toNodeId);
    if (request.requireStepFree && forwardNode && !forwardNode.accessible) continue;

    addStep(edge.fromNodeId, {
      edgeId: edge.edgeId,
      fromNodeId: edge.fromNodeId,
      toNodeId: edge.toNodeId,
      connectorType: edge.connectorType,
      stepFree: edge.stepFree,
      estimatedSeconds: edge.estimatedSeconds,
      instruction: edge.instruction,
    });

    if (edge.bidirectional) {
      const reverseNode = nodeMap.get(edge.fromNodeId);
      if (!request.requireStepFree || (reverseNode && reverseNode.accessible)) {
        addStep(edge.toNodeId, {
          edgeId: edge.edgeId,
          fromNodeId: edge.toNodeId,
          toNodeId: edge.fromNodeId,
          connectorType: edge.connectorType,
          stepFree: edge.stepFree,
          estimatedSeconds: edge.estimatedSeconds,
          instruction: edge.instruction,
        });
      }
    }
  }

  // Dijkstra for non-negative edge travel times (small bounded station graphs)
  const distances = new Map<string, number>([[request.fromNodeId, 0]]);
  const previous = new Map<string, IndoorRouteStep>();
  const visited = new Set<string>();
  const queue = new Set<string>([request.fromNodeId]);

  while (queue.size > 0) {
    let current: string | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (const candidate of queue) {
      const dist = distances.get(candidate) ?? Number.POSITIVE_INFINITY;
      if (dist < bestDistance) {
        bestDistance = dist;
        current = candidate;
      }
    }

    if (current === null) break;
    queue.delete(current);
    if (current === request.toNodeId) break;
    visited.add(current);

    for (const step of adjacency.get(current) ?? []) {
      if (visited.has(step.toNodeId)) continue;
      const candidateDist = bestDistance + Math.max(1, step.estimatedSeconds);
      const knownDist = distances.get(step.toNodeId) ?? Number.POSITIVE_INFINITY;
      if (candidateDist < knownDist) {
        distances.set(step.toNodeId, candidateDist);
        previous.set(step.toNodeId, step);
        queue.add(step.toNodeId);
      }
    }
  }

  if (!previous.has(request.toNodeId)) {
    return {
      available: false,
      steps: [],
      totalEstimatedSeconds: 0,
      provenance: {
        ...provenance,
        confidence: 'unavailable',
      },
      unavailableReason: request.requireStepFree
        ? 'No step-free indoor path is currently available between the selected nodes.'
        : 'No indoor path found between the selected nodes.',
    };
  }

  const path: IndoorRouteStep[] = [];
  let cursor = request.toNodeId;
  while (cursor !== request.fromNodeId) {
    const step = previous.get(cursor);
    if (!step) break;
    path.push(step);
    cursor = step.fromNodeId;
  }
  path.reverse();

  return {
    available: true,
    steps: path,
    totalEstimatedSeconds: distances.get(request.toNodeId) ?? 0,
    provenance,
  };
}
