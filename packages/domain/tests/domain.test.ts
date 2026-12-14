import { describe, expect, it } from 'vitest';
import {
  createEstimatedValue,
  createUnavailableValue,
  createVerifiedValue,
  detectNearestCity,
  findIndoorPath,
  getCrowdPresentationLabel,
  isProvenanceStale,
  isSafetyShareActive,
  isTicketValidForTravel,
  normalizeLocale,
  requiresPassengerConfirmation,
  resolveAdaptivePollingIntervalMs,
  type IndoorGraphEdge,
  type IndoorGraphNode,
} from '../src/index.js';

describe('provenance domain rules', () => {
  it('marks unavailable and expired provenance as stale', () => {
    const unavailable = createUnavailableValue<string>('feed-1', '2026-12-14T00:00:00.000Z');
    expect(isProvenanceStale(unavailable.provenance, Date.parse('2026-12-14T00:00:00.000Z'))).toBe(
      true,
    );

    const verified = createVerifiedValue(
      'Platform 2',
      'operator_feed',
      'feed-1',
      '2026-12-14T00:00:00.000Z',
      60_000,
    );
    expect(isProvenanceStale(verified.provenance, Date.parse('2026-12-14T00:00:30.000Z'))).toBe(
      false,
    );
    expect(isProvenanceStale(verified.provenance, Date.parse('2026-12-14T00:01:00.000Z'))).toBe(
      true,
    );
  });

  it('requires passenger confirmation when confidence is estimated or stale', () => {
    const estimated = createEstimatedValue(
      'Central Station',
      'device_sensor',
      'gps',
      '2026-12-14T00:00:00.000Z',
    );
    expect(requiresPassengerConfirmation(estimated.provenance)).toBe(true);

    const freshVerified = createVerifiedValue(
      'Central Station',
      'operator_feed',
      'gate-tap',
      '2026-12-14T00:00:00.000Z',
      60_000,
    );
    expect(
      requiresPassengerConfirmation(
        freshVerified.provenance,
        Date.parse('2026-12-14T00:00:15.000Z'),
      ),
    ).toBe(false);
    expect(
      requiresPassengerConfirmation(
        freshVerified.provenance,
        Date.parse('2026-12-14T00:02:00.000Z'),
      ),
    ).toBe(true);
  });
});

describe('indoor routing domain rules', () => {
  const nodes: IndoorGraphNode[] = [
    {
      nodeId: 'gate-north',
      stationId: 'st-central',
      nodeType: 'gate',
      levelLabel: 'Concourse',
      label: 'North Gate',
      accessible: true,
    },
    {
      nodeId: 'stairs-1',
      stationId: 'st-central',
      nodeType: 'stairs',
      levelLabel: 'Mezzanine',
      label: 'Central Stairs',
      accessible: false,
    },
    {
      nodeId: 'lift-1',
      stationId: 'st-central',
      nodeType: 'lift',
      levelLabel: 'Lift Lobby',
      label: 'Lift A',
      accessible: true,
    },
    {
      nodeId: 'plat-1',
      stationId: 'st-central',
      nodeType: 'platform',
      levelLabel: 'Platform',
      label: 'Platform 1',
      accessible: true,
    },
  ];

  const edges: IndoorGraphEdge[] = [
    {
      edgeId: 'e-stairs',
      fromNodeId: 'gate-north',
      toNodeId: 'plat-1',
      connectorType: 'stairs',
      bidirectional: true,
      stepFree: false,
      outOfService: false,
      estimatedSeconds: 45,
      instruction: 'Take central stairs down to Platform 1.',
    },
    {
      edgeId: 'e-lift-1',
      fromNodeId: 'gate-north',
      toNodeId: 'lift-1',
      connectorType: 'corridor',
      bidirectional: true,
      stepFree: true,
      outOfService: false,
      estimatedSeconds: 40,
      instruction: 'Follow corridor to Lift A.',
    },
    {
      edgeId: 'e-lift-2',
      fromNodeId: 'lift-1',
      toNodeId: 'plat-1',
      connectorType: 'lift',
      bidirectional: true,
      stepFree: true,
      outOfService: false,
      estimatedSeconds: 50,
      instruction: 'Take Lift A down to Platform 1.',
    },
  ];

  const provenance = {
    confidence: 'verified' as const,
    source: 'static_schedule' as const,
    sourceId: 'station-survey-v1',
    observedAt: '2026-12-14T00:00:00.000Z',
  };

  it('selects faster stairs for general route and lift path for step-free route', () => {
    const general = findIndoorPath(
      nodes,
      edges,
      {
        stationId: 'st-central',
        fromNodeId: 'gate-north',
        toNodeId: 'plat-1',
        requireStepFree: false,
      },
      provenance,
    );
    expect(general.available).toBe(true);
    expect(general.steps.map((s) => s.edgeId)).toEqual(['e-stairs']);

    const stepFree = findIndoorPath(
      nodes,
      edges,
      {
        stationId: 'st-central',
        fromNodeId: 'gate-north',
        toNodeId: 'plat-1',
        requireStepFree: true,
      },
      provenance,
    );
    expect(stepFree.available).toBe(true);
    expect(stepFree.steps.map((s) => s.edgeId)).toEqual(['e-lift-1', 'e-lift-2']);
  });

  it('returns unavailable when an out-of-service lift blocks the only step-free path', () => {
    const brokenLiftEdges = edges.map((edge) =>
      edge.edgeId === 'e-lift-2' ? { ...edge, outOfService: true } : edge,
    );

    const result = findIndoorPath(
      nodes,
      brokenLiftEdges,
      {
        stationId: 'st-central',
        fromNodeId: 'gate-north',
        toNodeId: 'plat-1',
        requireStepFree: true,
      },
      provenance,
    );

    expect(result.available).toBe(false);
    expect(result.provenance.confidence).toBe('unavailable');
    expect(result.steps).toHaveLength(0);
  });
});

describe('crowd, ticketing, and safety policies', () => {
  it('never labels non-operator or stale crowd estimates as official occupancy', () => {
    const now = Date.parse('2026-12-14T00:01:00.000Z');

    expect(
      getCrowdPresentationLabel(
        {
          level: 'high',
          isOfficialOperatorFeed: false,
          provenance: {
            confidence: 'verified',
            source: 'derived_model',
            sourceId: 'crowd-model',
            observedAt: '2026-12-14T00:00:50.000Z',
            staleAfterMs: 120_000,
          },
        },
        now,
      ),
    ).toBe('estimated_crowd');

    expect(
      getCrowdPresentationLabel(
        {
          level: 'moderate',
          isOfficialOperatorFeed: true,
          provenance: {
            confidence: 'verified',
            source: 'operator_feed',
            sourceId: 'op-feed',
            observedAt: '2026-12-14T00:00:50.000Z',
            staleAfterMs: 120_000,
          },
        },
        now,
      ),
    ).toBe('official_occupancy');
  });

  it('only validates tickets with confirmed status and provider confirmation id', () => {
    const now = Date.parse('2026-12-14T00:00:00.000Z');
    expect(
      isTicketValidForTravel(
        {
          ticketId: 't-1',
          providerId: 'op-ticketing',
          providerConfirmationId: null,
          status: 'confirmed',
          expiresAt: '2026-12-14T02:00:00.000Z',
        },
        now,
      ),
    ).toBe(false);

    expect(
      isTicketValidForTravel(
        {
          ticketId: 't-2',
          providerId: 'op-ticketing',
          providerConfirmationId: 'CONF-123',
          status: 'confirmed',
          expiresAt: '2026-12-14T02:00:00.000Z',
        },
        now,
      ),
    ).toBe(true);
  });

  it('respects user stop and expiration for safety share sessions', () => {
    const now = Date.parse('2026-12-14T00:30:00.000Z');
    expect(
      isSafetyShareActive(
        {
          sessionId: 's-1',
          userConsented: true,
          active: true,
          expiresAt: '2026-12-14T01:00:00.000Z',
        },
        now,
      ),
    ).toBe(true);

    expect(
      isSafetyShareActive(
        {
          sessionId: 's-1',
          userConsented: true,
          active: true,
          expiresAt: '2026-12-14T01:00:00.000Z',
          stoppedByUserAt: '2026-12-14T00:20:00.000Z',
        },
        now,
      ),
    ).toBe(false);
  });
});

describe('adaptive polling and locale preferences', () => {
  it('normalizes supported Indian locales and defaults to English', () => {
    expect(normalizeLocale('or-IN')).toBe('or');
    expect(normalizeLocale('hi-IN')).toBe('hi');
    expect(normalizeLocale('TA')).toBe('ta');
    expect(normalizeLocale('en-IN')).toBe('en');
    expect(normalizeLocale('fr-FR')).toBe('en');
    expect(normalizeLocale(undefined)).toBe('en');
  });

  it('pauses polling in background or offline and bounds active intervals', () => {
    expect(resolveAdaptivePollingIntervalMs({ tier: 'live_active', appState: 'active' })).toBe(
      15_000,
    );
    expect(resolveAdaptivePollingIntervalMs({ tier: 'balanced', appState: 'active' })).toBe(30_000);
    expect(resolveAdaptivePollingIntervalMs({ tier: 'battery_saver', appState: 'active' })).toBe(
      60_000,
    );
    expect(resolveAdaptivePollingIntervalMs({ tier: 'live_active', appState: 'background' })).toBe(
      false,
    );
    expect(
      resolveAdaptivePollingIntervalMs({
        tier: 'live_active',
        appState: 'active',
        isOffline: true,
      }),
    ).toBe(false);
  });

  it('detects the nearest metro city within radius and returns null outside coverage', () => {
    const cities = [
      { cityCode: 'delhi-ncr', center: { lat: 28.6139, lng: 77.209 } },
      { cityCode: 'mumbai', center: { lat: 19.076, lng: 72.8777 } },
      { cityCode: 'bhubaneswar', center: { lat: 20.2961, lng: 85.8245 } },
    ];

    const nearBhubaneswar = detectNearestCity({ lat: 20.27, lng: 85.84 }, cities);
    expect(nearBhubaneswar?.cityCode).toBe('bhubaneswar');

    const nearDelhi = detectNearestCity({ lat: 28.55, lng: 77.25 }, cities);
    expect(nearDelhi?.cityCode).toBe('delhi-ncr');

    const outsideCoverage = detectNearestCity({ lat: 51.5072, lng: -0.1276 }, cities);
    expect(outsideCoverage).toBeNull();
  });
});
