import type { IndoorRouteResponse, StationGateDto } from '@metroai/contracts';
import type { SupportedLocale } from '@metroai/domain';

export type IndoorGuideMode = 'transfer_or_exit' | 'cab_pickup';

export interface InterchangeGuideTarget {
  readonly stationId?: string | null;
  readonly stationName: string;
  readonly stationLocation?: { readonly lat: number; readonly lng: number } | null;
  readonly fromLineId: string | null;
  readonly fromLineName: string | null;
  readonly fromLineColorHex: string | null;
  readonly fromPlatformLabel?: string | null;
  readonly toLineId: string | null;
  readonly toLineName: string | null;
  readonly toLineColorHex: string | null;
  readonly toPlatformLabel?: string | null;
  readonly towards: string | null;
  readonly walkMinutes: number;
  readonly gates: readonly StationGateDto[];
  readonly stepFree: boolean;
}

export type MapNodeKind =
  'arrival' | 'corridor' | 'escalator' | 'lift' | 'gate' | 'platform' | 'cab';

export interface FloorplanNode {
  readonly id: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly kind: MapNodeKind;
  readonly x: number;
  readonly y: number;
}

export interface FloorplanStep {
  readonly id: string;
  readonly nodeId: string;
  readonly turnType: 'straight' | 'left' | 'right' | 'escalator' | 'lift' | 'board' | 'cab';
  readonly distanceMeters: number;
  readonly headlineEn: string;
  readonly headlineHi: string;
  readonly voiceEn: string;
  readonly voiceHi: string;
}

export interface DecoyFloorplanEdge {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly label?: string;
}

export interface IndoorShortestPathPlan {
  readonly stationName: string;
  readonly totalDistanceMeters: number;
  readonly estimatedMinutes: number;
  readonly nodes: readonly FloorplanNode[];
  readonly decoyEdges: readonly DecoyFloorplanEdge[];
  readonly steps: readonly FloorplanStep[];
  readonly sourceKind: 'verified_indoor_graph' | 'estimated_layout';
  readonly confidenceNote: string;
}

export interface ShortestPathTargetInput {
  readonly stationName: string;
  readonly fromLineLabel: string;
  readonly toLineLabel: string;
  readonly isInterchange: boolean;
  readonly towards: string | null;
  readonly walkMinutes: number;
  readonly stepFree: boolean;
  readonly gates: readonly StationGateDto[];
  readonly mode: IndoorGuideMode;
  readonly verifiedRoute?: IndoorRouteResponse['data'] | null;
}

/**
 * Builds an explicit 2D indoor shortest-path map + meter-by-meter turn commands.
 * Uses backend verified indoor edges when published, and clearly flags estimated
 * schematic geometry otherwise without fabricating blueprint accuracy.
 */
export function buildIndoorShortestPathPlan(
  input: ShortestPathTargetInput,
): IndoorShortestPathPlan {
  const verifiedSteps = input.verifiedRoute?.available ? input.verifiedRoute.steps : [];

  if (verifiedSteps.length >= 2) {
    const stepCount = verifiedSteps.length;
    const totalSeconds = Math.max(30, input.verifiedRoute?.totalEstimatedSeconds ?? 120);
    const totalDistanceMeters = Math.round(totalSeconds * 1.15);
    const nodes: FloorplanNode[] = verifiedSteps.map((step, idx) => {
      const ratio = idx / Math.max(1, stepCount - 1);
      const x = Math.round(34 + ratio * 252);
      const y = idx % 2 === 0 ? 128 : 66;
      const mappedKind: MapNodeKind =
        idx === 0
          ? 'arrival'
          : idx === stepCount - 1
            ? input.mode === 'cab_pickup'
              ? 'cab'
              : 'platform'
            : step.connectorType === 'escalator'
              ? 'escalator'
              : step.connectorType === 'lift'
                ? 'lift'
                : step.connectorType === 'gate'
                  ? 'gate'
                  : 'corridor';
      return {
        id: step.toNodeId,
        label: step.instruction,
        shortLabel: `${idx + 1}`,
        kind: mappedKind,
        x,
        y,
      };
    });

    const steps: FloorplanStep[] = verifiedSteps.map((step, idx) => {
      const distMeters = Math.max(8, Math.round(step.estimatedSeconds * 1.15));
      const turnType: FloorplanStep['turnType'] =
        step.connectorType === 'escalator'
          ? 'escalator'
          : step.connectorType === 'lift'
            ? 'lift'
            : idx === stepCount - 1
              ? input.mode === 'cab_pickup'
                ? 'cab'
                : 'board'
              : idx % 2 === 1
                ? 'right'
                : 'straight';
      return {
        id: step.edgeId,
        nodeId: step.toNodeId,
        turnType,
        distanceMeters: distMeters,
        headlineEn: step.instruction,
        headlineHi: step.instruction,
        voiceEn: `${step.instruction} (${distMeters} meters)`,
        voiceHi: `${distMeters} मीटर आगे: ${step.instruction}`,
      };
    });

    return {
      stationName: input.stationName,
      totalDistanceMeters,
      estimatedMinutes: Math.max(1, Math.round(totalSeconds / 60)),
      nodes,
      decoyEdges: [
        { x1: 34, y1: 128, x2: 286, y2: 128, label: 'Longer outer loop' },
        { x1: 160, y1: 66, x2: 160, y2: 168, label: 'South Gate' },
      ],
      steps,
      sourceKind: 'verified_indoor_graph',
      confidenceNote: 'Verified station indoor routing graph.',
    };
  }

  const gateLabel = input.gates[0]?.label ?? 'Gate 1 (Main Concourse)';
  const verticalAccessEn = input.stepFree ? 'lift' : 'escalator';
  const verticalAccessHi = input.stepFree ? 'लिफ्ट' : 'एस्केलेटर';

  if (input.mode === 'cab_pickup') {
    const nodes: FloorplanNode[] = [
      {
        id: 'pf-arr',
        label: input.fromLineLabel,
        shortLabel: 'Train',
        kind: 'arrival',
        x: 34,
        y: 146,
      },
      {
        id: 'v-acc',
        label: input.stepFree ? 'Lift' : 'Escalator',
        shortLabel: input.stepFree ? 'Lift' : 'Esc',
        kind: input.stepFree ? 'lift' : 'escalator',
        x: 112,
        y: 146,
      },
      { id: 'afc', label: 'AFC Exit', shortLabel: 'AFC', kind: 'gate', x: 164, y: 84 },
      { id: 'exit-g', label: gateLabel, shortLabel: 'Exit', kind: 'gate', x: 236, y: 84 },
      { id: 'cab-bay', label: 'Cab / Auto Bay', shortLabel: 'Cab', kind: 'cab', x: 288, y: 42 },
    ];

    const steps: FloorplanStep[] = [
      {
        id: 'cab-1',
        nodeId: 'pf-arr',
        turnType: 'straight',
        distanceMeters: 20,
        headlineEn: 'Walk 20m straight toward exit concourse signs',
        headlineHi: 'सीधे 20 मीटर एग्ज़िट साइन की ओर चलें',
        voiceEn: `Step off the train and walk straight for 20 meters toward exit concourse.`,
        voiceHi: `ट्रेन से उतरें और एग्ज़िट की ओर सीधे 20 मीटर चलें।`,
      },
      {
        id: 'cab-2',
        nodeId: 'v-acc',
        turnType: input.stepFree ? 'lift' : 'escalator',
        distanceMeters: 15,
        headlineEn: `Turn left after 20m and take ${verticalAccessEn} to AFC gates`,
        headlineHi: `20 मीटर बाद बाएं मुड़ें और ${verticalAccessHi} लेकर AFC गेट पर आएं`,
        voiceEn: `After 20 meters, turn left and take the ${verticalAccessEn} to the concourse AFC gates.`,
        voiceHi: `20 मीटर के बाद बाएं मुड़ें और ${verticalAccessHi} लेकर AFC गेट तक जाएं।`,
      },
      {
        id: 'cab-3',
        nodeId: 'afc',
        turnType: 'right',
        distanceMeters: 20,
        headlineEn: `Tap QR/NCMC card, then turn right after 20m toward ${gateLabel}`,
        headlineHi: `टिकट स्कैन कर 20 मीटर बाद ${gateLabel} की ओर दाएं मुड़ें`,
        voiceEn: `Exit the AFC gate and turn right after 20 meters toward ${gateLabel}.`,
        voiceHi: `AFC गेट से बाहर आकर 20 मीटर बाद दाएं मुड़ें और ${gateLabel} से बाहर निकलें।`,
      },
      {
        id: 'cab-4',
        nodeId: 'cab-bay',
        turnType: 'cab',
        distanceMeters: 25,
        headlineEn: 'Turn left outside gate for designated Cab & Auto pickup lane',
        headlineHi: 'गेट के बाहर 25 मीटर बाएं मुड़कर कैब और ऑटो पिकअप ज़ोन पहुंचें',
        voiceEn: `Turn left outside the gate and walk 25 meters to reach the Cab and Auto pickup lane.`,
        voiceHi: `गेट के बाहर बाएं मुड़कर 25 मीटर आगे कैब और ऑटो पिकअप लेन है।`,
      },
    ];

    return {
      stationName: input.stationName,
      totalDistanceMeters: 80,
      estimatedMinutes: Math.max(2, input.walkMinutes),
      nodes,
      decoyEdges: [
        { x1: 112, y1: 146, x2: 288, y2: 146, label: 'Far stairwell' },
        { x1: 164, y1: 84, x2: 164, y2: 34, label: 'Opposite gate' },
      ],
      steps,
      sourceKind: 'estimated_layout',
      confidenceNote:
        'Estimated shortest exit & cab path — follow overhead station exit boards and gate signs.',
    };
  }

  if (input.isInterchange) {
    const nodes: FloorplanNode[] = [
      { id: 'ic-1', label: input.fromLineLabel, shortLabel: 'Arr', kind: 'arrival', x: 34, y: 144 },
      {
        id: 'ic-2',
        label: input.stepFree ? 'Lift Zone' : 'Escalator',
        shortLabel: input.stepFree ? 'Lift' : 'Esc',
        kind: input.stepFree ? 'lift' : 'escalator',
        x: 114,
        y: 144,
      },
      {
        id: 'ic-3',
        label: 'Transfer Walkway',
        shortLabel: 'Link',
        kind: 'corridor',
        x: 194,
        y: 82,
      },
      {
        id: 'ic-4',
        label: input.toLineLabel,
        shortLabel: 'Board',
        kind: 'platform',
        x: 284,
        y: 52,
      },
    ];

    const steps: FloorplanStep[] = [
      {
        id: 'ic-step-1',
        nodeId: 'ic-1',
        turnType: 'straight',
        distanceMeters: 20,
        headlineEn: `Walk 20m straight along ${input.fromLineLabel} platform`,
        headlineHi: `${input.fromLineLabel} प्लेटफॉर्म पर 20 मीटर सीधे चलें`,
        voiceEn: `Alight at ${input.stationName} and walk straight for 20 meters along the colored floor strip.`,
        voiceHi: `${input.stationName} पर उतरें और रंगीन फ्लोर लाइन पर 20 मीटर सीधे चलें।`,
      },
      {
        id: 'ic-step-2',
        nodeId: 'ic-2',
        turnType: 'right',
        distanceMeters: 18,
        headlineEn: `Turn right after 20m to take the interchange ${verticalAccessEn}`,
        headlineHi: `20 मीटर बाद दाएं मुड़कर इंटरचेंज ${verticalAccessHi} लें`,
        voiceEn: `After 20 meters, turn right and take the ${verticalAccessEn} toward ${input.toLineLabel}.`,
        voiceHi: `20 मीटर के बाद दाएं मुड़ें और ${input.toLineLabel} के लिए ${verticalAccessHi} लें।`,
      },
      {
        id: 'ic-step-3',
        nodeId: 'ic-3',
        turnType: 'left',
        distanceMeters: 22,
        headlineEn: `Turn left after 18m onto ${input.toLineLabel} transfer walkway`,
        headlineHi: `18 मीटर बाद बाएं मुड़कर ${input.toLineLabel} कॉरिडोर में जाएं`,
        voiceEn: `After 18 meters, turn left onto the shortest transfer corridor toward ${input.toLineLabel}.`,
        voiceHi: `18 मीटर के बाद बाएं मुड़ें और शॉर्टेस्ट इंटरचेंज कॉरिडोर से आगे बढ़ें।`,
      },
      {
        id: 'ic-step-4',
        nodeId: 'ic-4',
        turnType: 'board',
        distanceMeters: 15,
        headlineEn: `Straight 15m to board ${input.toLineLabel}${input.towards ? ` (${input.towards})` : ''}`,
        headlineHi: `15 मीटर सीधे जाकर ${input.toLineLabel} प्लेटफॉर्म पहुंचें`,
        voiceEn: `Walk 15 meters straight and confirm overhead signage for ${input.toLineLabel}${input.towards ? ` towards ${input.towards}` : ''}.`,
        voiceHi: `15 मीटर सीधे चलकर ${input.toLineLabel}${input.towards ? `, ${input.towards} की ओर` : ''} का प्लेटफॉर्म साइन बोर्ड जांचें।`,
      },
    ];

    return {
      stationName: input.stationName,
      totalDistanceMeters: 75,
      estimatedMinutes: Math.max(1, input.walkMinutes),
      nodes,
      decoyEdges: [
        { x1: 114, y1: 144, x2: 284, y2: 144, label: 'Longer detour' },
        { x1: 194, y1: 82, x2: 194, y2: 162, label: 'Concourse exit' },
      ],
      steps,
      sourceKind: 'estimated_layout',
      confidenceNote:
        'Estimated shortest interchange corridor — follow colored floor strips & overhead arrows.',
    };
  }

  // Standard destination exit shortest path
  const nodes: FloorplanNode[] = [
    { id: 'ex-1', label: 'Platform', shortLabel: 'Arr', kind: 'arrival', x: 36, y: 142 },
    {
      id: 'ex-2',
      label: input.stepFree ? 'Lift' : 'Escalator',
      shortLabel: input.stepFree ? 'Lift' : 'Esc',
      kind: input.stepFree ? 'lift' : 'escalator',
      x: 120,
      y: 142,
    },
    { id: 'ex-3', label: 'AFC Exit Gates', shortLabel: 'AFC', kind: 'gate', x: 204, y: 86 },
    { id: 'ex-4', label: gateLabel, shortLabel: 'Exit', kind: 'gate', x: 284, y: 56 },
  ];

  const steps: FloorplanStep[] = [
    {
      id: 'ex-step-1',
      nodeId: 'ex-1',
      turnType: 'straight',
      distanceMeters: 20,
      headlineEn: 'Walk 20m straight toward concourse exit signage',
      headlineHi: 'कॉनकोर्स एग्ज़िट की ओर सीधे 20 मीटर चलें',
      voiceEn: `Step off at ${input.stationName} and walk straight 20 meters toward exit stairs or lift.`,
      voiceHi: `${input.stationName} पर उतरकर सीधे 20 मीटर बाहर निकलने की सीढ़ी या लिफ्ट की ओर बढ़ें।`,
    },
    {
      id: 'ex-step-2',
      nodeId: 'ex-2',
      turnType: 'left',
      distanceMeters: 15,
      headlineEn: `Turn left after 20m to use ${verticalAccessEn} to AFC gates`,
      headlineHi: `20 मीटर बाद बाएं मुड़कर AFC गेट के लिए ${verticalAccessHi} लें`,
      voiceEn: `After 20 meters, turn left to take the ${verticalAccessEn} to AFC ticket exit gates.`,
      voiceHi: `20 मीटर बाद बाएं मुड़ें और ${verticalAccessHi} से AFC एग्ज़िट गेट पर आएं।`,
    },
    {
      id: 'ex-step-3',
      nodeId: 'ex-4',
      turnType: 'right',
      distanceMeters: 20,
      headlineEn: `Scan ticket and turn right 20m toward ${gateLabel}`,
      headlineHi: `टिकट स्कैन करके 20 मीटर दाएं मुड़ें (${gateLabel})`,
      voiceEn: `Scan your ticket at the gate and turn right for 20 meters to exit via ${gateLabel}.`,
      voiceHi: `AFC गेट पर टिकट स्कैन करके 20 मीटर दाएं मुड़ें और ${gateLabel} से बाहर निकलें।`,
    },
  ];

  return {
    stationName: input.stationName,
    totalDistanceMeters: 55,
    estimatedMinutes: Math.max(1, input.walkMinutes),
    nodes,
    decoyEdges: [{ x1: 120, y1: 142, x2: 284, y2: 142, label: 'Longer gate' }],
    steps,
    sourceKind: 'estimated_layout',
    confidenceNote: 'Estimated shortest exit path — follow overhead station exit & gate boards.',
  };
}

export function getStepTextByLocale(
  step: FloorplanStep,
  locale: SupportedLocale,
): { readonly headline: string; readonly voice: string } {
  if (locale === 'hi') {
    return { headline: step.headlineHi, voice: step.voiceHi };
  }
  return { headline: step.headlineEn, voice: step.voiceEn };
}

export interface LatLngPoint {
  readonly lat: number;
  readonly lng: number;
}

export type LiveWalkDirectionStatus =
  'waiting_gps' | 'on_track' | 'drifting' | 'off_route' | 'arrived';

export interface LiveWalkTrackingState {
  readonly status: LiveWalkDirectionStatus;
  readonly totalRouteMeters: number;
  readonly coveredMeters: number;
  readonly remainingMeters: number;
  readonly progressFraction: number;
  readonly crossTrackDeviationMeters: number;
  readonly trailWalkedMeters: number;
  readonly targetBearingDeg: number | null;
  readonly statusLabel: string;
}

function geoDistanceMetersLocal(a: LatLngPoint, b: LatLngPoint): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

function geoBearingDegreesLocal(from: LatLngPoint, to: LatLngPoint): number {
  const lat1 = (from.lat * Math.PI) / 180;
  const lat2 = (to.lat * Math.PI) / 180;
  const dLng = ((to.lng - from.lng) * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (Math.round((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360;
}

/**
 * Evaluates live pedestrian progress along a street or station route:
 * returns covered meters (rendered grey), remaining rest distance (rendered blue),
 * perpendicular cross-track deviation, and On-Track vs Off-Route guidance status.
 */
export function computeLiveWalkTracking(params: {
  readonly startCoords: LatLngPoint | null;
  readonly currentCoords: LatLngPoint | null;
  readonly destinationCoords: LatLngPoint | null;
  readonly trailPoints: readonly LatLngPoint[];
  readonly nominalPlanMeters: number;
}): LiveWalkTrackingState {
  const { startCoords, currentCoords, destinationCoords, trailPoints, nominalPlanMeters } = params;

  let trailWalkedMeters = 0;
  for (let i = 1; i < trailPoints.length; i++) {
    const prev = trailPoints[i - 1];
    const curr = trailPoints[i];
    if (prev && curr) {
      trailWalkedMeters += geoDistanceMetersLocal(prev, curr);
    }
  }
  const roundedTrail = Math.round(trailWalkedMeters);

  if (!currentCoords) {
    return {
      status: 'waiting_gps',
      totalRouteMeters: nominalPlanMeters,
      coveredMeters: 0,
      remainingMeters: nominalPlanMeters,
      progressFraction: 0,
      crossTrackDeviationMeters: 0,
      trailWalkedMeters: 0,
      targetBearingDeg: null,
      statusLabel: 'Locking live GPS...',
    };
  }

  const origin = startCoords ?? currentCoords;
  if (!destinationCoords) {
    const covered = Math.min(nominalPlanMeters, roundedTrail);
    const remaining = Math.max(0, nominalPlanMeters - covered);
    const progress = nominalPlanMeters > 0 ? Math.min(1, covered / nominalPlanMeters) : 0;
    return {
      status: remaining <= 8 ? 'arrived' : 'on_track',
      totalRouteMeters: nominalPlanMeters,
      coveredMeters: covered,
      remainingMeters: remaining,
      progressFraction: progress,
      crossTrackDeviationMeters: 0,
      trailWalkedMeters: roundedTrail,
      targetBearingDeg: null,
      statusLabel:
        remaining <= 8
          ? 'Arrived at platform'
          : `On Track · ${covered} m covered · ${remaining} m left`,
    };
  }

  const startDist = geoDistanceMetersLocal(origin, destinationCoords);
  const currentDist = geoDistanceMetersLocal(currentCoords, destinationCoords);
  const totalRouteMeters = Math.max(
    1,
    Math.round(startDist > 120 ? startDist : Math.max(nominalPlanMeters, startDist)),
  );

  // Local tangent-plane projection (East, North in meters) relative to origin
  const cosLat = Math.cos((origin.lat * Math.PI) / 180);
  const px = (currentCoords.lng - origin.lng) * 111320 * cosLat;
  const py = (currentCoords.lat - origin.lat) * 110540;
  const bx = (destinationCoords.lng - origin.lng) * 111320 * cosLat;
  const by = (destinationCoords.lat - origin.lat) * 110540;
  const segLen = Math.hypot(bx, by);
  const t = segLen > 1 ? (px * bx + py * by) / (segLen * segLen) : 0;

  let crossTrack = 0;
  if (segLen > 1) {
    if (t < 0) {
      crossTrack = Math.hypot(px, py);
    } else if (t > 1) {
      crossTrack = Math.hypot(px - bx, py - by);
    } else {
      crossTrack = Math.abs(px * by - py * bx) / segLen;
    }
  }
  const roundedCrossTrack = Math.round(crossTrack);
  const targetBearingDeg =
    currentDist > 3 ? geoBearingDegreesLocal(currentCoords, destinationCoords) : null;

  const progressByDistance =
    startDist > 1 ? Math.max(0, Math.min(1, (startDist - currentDist) / startDist)) : 0;
  const remainingMeters =
    startDist > 120
      ? Math.round(currentDist)
      : Math.max(0, Math.round(totalRouteMeters * (1 - progressByDistance)));
  const coveredMeters = Math.max(
    0,
    startDist > 120
      ? Math.max(roundedTrail, Math.round(startDist - currentDist))
      : Math.round(totalRouteMeters - remainingMeters),
  );
  const progressFraction =
    totalRouteMeters > 0 ? Math.max(0, Math.min(1, coveredMeters / totalRouteMeters)) : 0;

  // Detect wrong direction / off-route: moved >= 16m further away OR strayed > 32m off corridor
  const movedAwayMeters = Math.round(currentDist - startDist);
  let status: LiveWalkDirectionStatus = 'on_track';
  let statusLabel = `On Track · ${coveredMeters} m walked · ${remainingMeters} m rest`;

  if (remainingMeters <= 15) {
    status = 'arrived';
    statusLabel = 'Arrived at destination';
  } else if (roundedCrossTrack > 32 || movedAwayMeters >= 18 || t < -0.15) {
    status = 'off_route';
    statusLabel =
      movedAwayMeters >= 18
        ? `Wrong direction (+${movedAwayMeters} m away) · Turn back`
        : `Off route by ${roundedCrossTrack} m · Rejoin blue path`;
  } else if (roundedCrossTrack > 18 || movedAwayMeters >= 8) {
    status = 'drifting';
    statusLabel = `Slight drift (${roundedCrossTrack} m) · Bear toward blue line`;
  }

  return {
    status,
    totalRouteMeters,
    coveredMeters,
    remainingMeters,
    progressFraction,
    crossTrackDeviationMeters: roundedCrossTrack,
    trailWalkedMeters: roundedTrail,
    targetBearingDeg,
    statusLabel,
  };
}

export interface PolylinePoint2D {
  readonly x: number;
  readonly y: number;
}

/**
 * Splits a 2D polyline at `progressFraction` (0..1) so the walked portion renders grey
 * and the remaining portion ahead renders royal blue.
 */
export function splitPolylineByProgress(
  points: readonly PolylinePoint2D[],
  progressFraction: number,
): {
  readonly coveredPoints: readonly PolylinePoint2D[];
  readonly remainingPoints: readonly PolylinePoint2D[];
  readonly currentPoint: PolylinePoint2D | null;
} {
  if (points.length === 0) {
    return { coveredPoints: [], remainingPoints: [], currentPoint: null };
  }
  const first = points[0];
  if (!first || points.length === 1) {
    return { coveredPoints: points, remainingPoints: points, currentPoint: first ?? null };
  }

  const clamped = Math.max(0, Math.min(1, progressFraction));
  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const d = a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 0;
    segLengths.push(d);
    totalLen += d;
  }

  if (clamped <= 0 || totalLen <= 0) {
    return { coveredPoints: [], remainingPoints: points, currentPoint: first };
  }
  const last = points[points.length - 1] ?? first;
  if (clamped >= 1) {
    return { coveredPoints: points, remainingPoints: [], currentPoint: last };
  }

  const targetDist = clamped * totalLen;
  let acc = 0;
  const coveredPoints: PolylinePoint2D[] = [first];
  for (let i = 0; i < segLengths.length; i++) {
    const segLen = segLengths[i] ?? 0;
    const a = points[i];
    const b = points[i + 1];
    if (!a || !b) continue;
    if (acc + segLen >= targetDist) {
      const localT = segLen > 0 ? (targetDist - acc) / segLen : 0;
      const splitPt = {
        x: Math.round((a.x + (b.x - a.x) * localT) * 10) / 10,
        y: Math.round((a.y + (b.y - a.y) * localT) * 10) / 10,
      };
      coveredPoints.push(splitPt);
      const remainingPoints: PolylinePoint2D[] = [splitPt, ...points.slice(i + 1)];
      return { coveredPoints, remainingPoints, currentPoint: splitPt };
    }
    acc += segLen;
    coveredPoints.push(b);
  }

  return { coveredPoints: points, remainingPoints: [], currentPoint: last };
}
