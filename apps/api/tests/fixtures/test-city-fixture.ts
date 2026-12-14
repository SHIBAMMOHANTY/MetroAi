import type { CityConfig, IndoorGraphEdge, IndoorGraphNode, StationSummary } from '@metroai/domain';
import type { CityTransitAdapter, TransitSegment } from '../../src/providers/city-adapter.js';
import { StaticCityTransitAdapter } from '../../src/providers/static-city-adapter.js';

export function createTestFixtureCityAdapter(): CityTransitAdapter {
  const datasetVersion = '2026.12.14-test-fixture';

  const config: CityConfig = {
    cityCode: 'test-metro',
    displayName: 'Test Metro Fixture',
    timezone: 'Asia/Kolkata',
    locales: ['en', 'hi'],
    operatorId: 'test-transit-authority',
    datasetVersion,
    operationalStatus: 'operational',
    center: { lat: 28.6328, lng: 77.2197 },
    capabilities: {
      liveFeed: false,
      indoorRouting: true,
      ticketing: false,
      crowdIntelligence: false,
    },
  };

  const stations: StationSummary[] = [
    {
      stationId: 'st-central',
      cityCode: 'test-metro',
      name: 'Central Interchange',
      lineIds: ['line-blue', 'line-yellow'],
      location: { lat: 28.6328, lng: 77.2197 },
      stepFreeAccess: true,
      hasLifts: true,
      hasTactilePaving: true,
      datasetVersion,
    },
    {
      stationId: 'st-north-gate',
      cityCode: 'test-metro',
      name: 'North Gate',
      lineIds: ['line-yellow'],
      location: { lat: 28.6415, lng: 77.2219 },
      stepFreeAccess: true,
      hasLifts: true,
      hasTactilePaving: true,
      datasetVersion,
    },
    {
      stationId: 'st-east-market',
      cityCode: 'test-metro',
      name: 'East Market',
      lineIds: ['line-blue'],
      location: { lat: 28.6312, lng: 77.2342 },
      stepFreeAccess: false,
      hasLifts: false,
      hasTactilePaving: true,
      datasetVersion,
    },
    {
      stationId: 'st-civic-park',
      cityCode: 'test-metro',
      name: 'Civic Park',
      lineIds: ['line-blue'],
      location: { lat: 28.6275, lng: 77.2095 },
      stepFreeAccess: true,
      hasLifts: true,
      hasTactilePaving: true,
      datasetVersion,
    },
  ];

  const segments: TransitSegment[] = [
    {
      lineId: 'line-blue',
      fromStationId: 'st-civic-park',
      toStationId: 'st-central',
      estimatedMinutes: 4,
      stepFree: true,
    },
    {
      lineId: 'line-blue',
      fromStationId: 'st-central',
      toStationId: 'st-east-market',
      estimatedMinutes: 5,
      stepFree: false,
    },
    {
      lineId: 'line-yellow',
      fromStationId: 'st-central',
      toStationId: 'st-north-gate',
      estimatedMinutes: 4,
      stepFree: true,
    },
  ];

  const indoorNodes: IndoorGraphNode[] = [
    {
      nodeId: 'gate-main',
      stationId: 'st-central',
      nodeType: 'gate',
      levelLabel: 'Concourse',
      label: 'Main Concourse Fare Gates',
      accessible: true,
    },
    {
      nodeId: 'lift-concourse',
      stationId: 'st-central',
      nodeType: 'lift',
      levelLabel: 'Concourse',
      label: 'Lift A (Concourse to Platforms)',
      accessible: true,
    },
    {
      nodeId: 'plat-blue',
      stationId: 'st-central',
      nodeType: 'platform',
      levelLabel: 'Level -1',
      label: 'Blue Line Platform',
      accessible: true,
    },
    {
      nodeId: 'plat-yellow',
      stationId: 'st-central',
      nodeType: 'platform',
      levelLabel: 'Level -2',
      label: 'Yellow Line Platform',
      accessible: true,
    },
  ];

  const indoorEdges: IndoorGraphEdge[] = [
    {
      edgeId: 'e-gate-blue-stairs',
      fromNodeId: 'gate-main',
      toNodeId: 'plat-blue',
      connectorType: 'stairs',
      bidirectional: true,
      stepFree: false,
      outOfService: false,
      estimatedSeconds: 45,
      instruction: 'Take Concourse Stairs down to Blue Line Platform.',
    },
    {
      edgeId: 'e-gate-lift',
      fromNodeId: 'gate-main',
      toNodeId: 'lift-concourse',
      connectorType: 'corridor',
      bidirectional: true,
      stepFree: true,
      outOfService: false,
      estimatedSeconds: 30,
      instruction: 'Follow tactile corridor west to Lift A.',
    },
    {
      edgeId: 'e-lift-blue',
      fromNodeId: 'lift-concourse',
      toNodeId: 'plat-blue',
      connectorType: 'lift',
      bidirectional: true,
      stepFree: true,
      outOfService: false,
      estimatedSeconds: 40,
      instruction: 'Take Lift A down to Level -1 (Blue Line Platform).',
    },
    {
      edgeId: 'e-lift-yellow',
      fromNodeId: 'lift-concourse',
      toNodeId: 'plat-yellow',
      connectorType: 'lift',
      bidirectional: true,
      stepFree: true,
      outOfService: false,
      estimatedSeconds: 55,
      instruction: 'Take Lift A down to Level -2 (Yellow Line Platform).',
    },
    {
      edgeId: 'e-blue-yellow-escalator',
      fromNodeId: 'plat-blue',
      toNodeId: 'plat-yellow',
      connectorType: 'escalator',
      bidirectional: true,
      stepFree: false,
      outOfService: false,
      estimatedSeconds: 35,
      instruction: 'Take interchange escalator between Blue Line and Yellow Line.',
    },
  ];

  return new StaticCityTransitAdapter({
    config,
    stations,
    segments,
    indoorNodes,
    indoorEdges,
  });
}
