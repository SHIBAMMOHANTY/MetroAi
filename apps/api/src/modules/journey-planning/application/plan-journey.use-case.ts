import type { CoachGuidanceDto, JourneyPlanData, JourneyPlanRequest } from '@metroai/contracts';
import {
  createEstimatedValue,
  createUnavailableValue,
  requiresPassengerConfirmation,
  type CityConfig,
} from '@metroai/domain';
import { notFoundError, validationError } from '../../../common/errors.js';
import type { CityAdapterRegistry } from '../../../providers/city-adapter.js';
import { planStaticTransitRoutes, type PlannedLeg } from '../domain/planner.js';

function buildEstimatedCoachGuidance(params: {
  readonly leg: PlannedLeg;
  readonly hasFollowingInterchange: boolean;
  readonly city: CityConfig;
  readonly observedAt: string;
}): CoachGuidanceDto | undefined {
  if (params.leg.mode !== 'metro') {
    return undefined;
  }

  const provenance = createEstimatedValue(
    params.hasFollowingInterchange ? 'middle_front_busy' : 'rear_balanced',
    'static_schedule',
    `${params.city.cityCode}:${params.city.datasetVersion}:coach-heuristic`,
    params.observedAt,
    300_000,
    'Heuristic transfer-zone coach density estimate; live operator coach weight sensors unavailable.',
  ).provenance;

  // Coach 1 (front) & middle coaches carry higher transfer density near concourse stairs/escalators.
  const coaches: CoachGuidanceDto['coaches'] = [1, 2, 3, 4, 5, 6].map((coachNumber) => {
    const positionLabel =
      coachNumber <= 2 ? 'front' : coachNumber <= 4 ? 'middle' : ('rear' as const);
    const relativeLoad =
      params.hasFollowingInterchange && coachNumber >= 3 && coachNumber <= 4
        ? ('high' as const)
        : coachNumber <= 2
          ? ('moderate' as const)
          : ('low' as const);
    return {
      coachNumber,
      positionLabel,
      relativeLoad,
      recommendedForExitOrTransfer: coachNumber >= 5,
    };
  });

  return {
    coachCount: 6,
    recommendedPositions: ['rear'],
    coaches,
    advisoryNote: params.hasFollowingInterchange
      ? `Middle coaches (3–4) align closest to ${params.leg.toStationName} interchange concourse; rear coaches (5–6) are typically lighter.`
      : `Rear coaches (5–6) typically offer more standing/seating space towards ${params.leg.toStationName}.`,
    provenance,
  };
}

export class PlanJourneyUseCase {
  public constructor(private readonly registry: CityAdapterRegistry) {}

  public execute(cityCode: string, input: JourneyPlanRequest): JourneyPlanData {
    if (input.fromStationId === input.toStationId) {
      throw validationError('Origin and destination stations must be different.');
    }

    const adapter = this.registry.getAdapter(cityCode);
    const city = adapter.getConfig();
    const stations = adapter.getStations();

    const originExists = stations.some((s) => s.stationId === input.fromStationId);
    const destinationExists = stations.some((s) => s.stationId === input.toStationId);
    if (!originExists || !destinationExists) {
      throw notFoundError('One or more requested stations do not exist in this city dataset.');
    }

    const routes = planStaticTransitRoutes({
      stations,
      segments: adapter.getSegments(),
      fromStationId: input.fromStationId,
      toStationId: input.toStationId,
      requireStepFree: input.requireStepFree,
    });

    if (routes.length === 0) {
      return {
        cityCode: city.cityCode,
        datasetVersion: city.datasetVersion,
        options: [],
      };
    }

    const lineById = new Map((adapter.getLines?.() ?? []).map((line) => [line.lineId, line]));
    const operatingWindows = adapter.getOperatingWindows?.() ?? {};
    const observedAt = new Date().toISOString();
    const degradedReasons: string[] = [];

    if (!city.capabilities.liveFeed) {
      degradedReasons.push(
        'Live train feed is unavailable; schedule durations are estimated from static network data.',
      );
    }
    if (!city.capabilities.crowdIntelligence) {
      degradedReasons.push('Crowd occupancy feed is unavailable for this city.');
    }

    const firstRoute = routes[0];
    const routeProvenance = input.userConfirmedLocation
      ? {
          confidence: 'user_confirmed' as const,
          source: 'user_input' as const,
          sourceId: 'passenger-confirmed-station',
          observedAt,
          staleAfterMs: 300_000,
        }
      : createEstimatedValue(
          firstRoute?.totalEstimatedMinutes ?? 0,
          'static_schedule',
          `${city.cityCode}:${city.datasetVersion}`,
          observedAt,
          300_000,
          'Derived from static timetable segments.',
        ).provenance;

    const platformUnavailable = createUnavailableValue<string>(
      `${city.operatorId}:platform-feed`,
      observedAt,
      'Live platform assignments are unavailable without an authorized operator feed.',
    );

    const istClock = new Intl.DateTimeFormat('en-GB', {
      timeZone: city.timezone || 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
    const [hhStr, mmStr] = istClock.split(':');
    const nowMinutes = (Number(hhStr) || 12) * 60 + (Number(mmStr) || 0);
    const isPeakHour =
      (nowMinutes >= 8 * 60 && nowMinutes <= 11 * 60) ||
      (nowMinutes >= 17 * 60 && nowMinutes <= 20 * 60 + 30);

    const estimatedCrowdProvenance = createEstimatedValue(
      isPeakHour ? 'peak_moderate_high' : 'off_peak_low_moderate',
      'static_schedule',
      `${city.cityCode}:${city.datasetVersion}:crowd-pattern`,
      observedAt,
      300_000,
      'Time-of-day crowd estimate from schedule pattern; live operator occupancy feed unavailable.',
    ).provenance;

    const scheduleUnavailable = createUnavailableValue<string>(
      `${city.operatorId}:timetable-bounds`,
      observedAt,
      'First/last train timetable bounds unavailable for this line feed.',
    ).provenance;

    return {
      cityCode: city.cityCode,
      datasetVersion: city.datasetVersion,
      options: routes.map((route, optionIdx) => ({
        routeId: `${input.fromStationId}__${input.toStationId}__${input.requireStepFree ? 'stepfree' : 'standard'}__${optionIdx + 1}`,
        totalEstimatedMinutes: route.totalEstimatedMinutes,
        interchangeCount: route.interchangeCount,
        stepFreeVerified: route.stepFreeVerified,
        fallbackMode: city.capabilities.liveFeed ? 'none' : 'static_schedule_only',
        requiresPassengerConfirmation: requiresPassengerConfirmation(routeProvenance),
        degradedReasons,
        provenance: routeProvenance,
        legs: route.legs.map((leg, index) => {
          const lineMeta = leg.lineId ? lineById.get(leg.lineId) : undefined;
          const windowMeta = leg.lineId ? operatingWindows[leg.lineId] : undefined;
          const nextLeg = route.legs[index + 1];
          const hasFollowingInterchange = nextLeg?.mode === 'interchange_walk';
          const coachGuidance = buildEstimatedCoachGuidance({
            leg,
            hasFollowingInterchange,
            city,
            observedAt,
          });

          const operatingWindow = windowMeta
            ? {
                firstTrainTime: windowMeta.firstTrainTime,
                lastTrainTime: windowMeta.lastTrainTime,
                provenance: createEstimatedValue(
                  windowMeta.lastTrainTime,
                  'static_schedule',
                  `${city.cityCode}:${city.datasetVersion}:${leg.lineId ?? 'line'}`,
                  observedAt,
                  86_400_000,
                  'First and last departure window derived from static GTFS stop_times.',
                ).provenance,
              }
            : {
                firstTrainTime: null,
                lastTrainTime: null,
                provenance: scheduleUnavailable,
              };

          return {
            legId: `leg-${index + 1}`,
            mode: leg.mode,
            lineId: leg.lineId,
            lineName: lineMeta?.name ?? null,
            lineColorHex: lineMeta?.colorHex ?? null,
            towards: leg.towards,
            distanceKm: leg.distanceKm,
            fromStationId: leg.fromStationId,
            fromStationName: leg.fromStationName,
            toStationId: leg.toStationId,
            toStationName: leg.toStationName,
            stopCount: leg.stopCount,
            estimatedMinutes: leg.estimatedMinutes,
            stops: leg.stops.map((stop) => ({
              stationId: stop.stationId,
              name: stop.name,
              location: stop.location,
              cumulativeMinutes: stop.cumulativeMinutes,
              estimatedDwellSeconds: stop.estimatedDwellSeconds,
              stepFreeAccess: stop.stepFreeAccess,
              ...(stop.gates ? { gates: [...stop.gates] } : {}),
            })),
            operatingWindow,
            platformAssignment: platformUnavailable,
            crowdSummary: {
              level:
                leg.mode !== 'metro'
                  ? ('moderate' as const)
                  : isPeakHour || hasFollowingInterchange
                    ? ('high' as const)
                    : ('moderate' as const),
              isOfficialOperatorFeed: false,
              provenance: estimatedCrowdProvenance,
            },
            ...(coachGuidance ? { coachGuidance } : {}),
          };
        }),
      })),
    };
  }
}
