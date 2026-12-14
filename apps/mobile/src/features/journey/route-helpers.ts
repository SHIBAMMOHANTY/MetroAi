import type {
  JourneyLegDto,
  JourneyOptionDto,
  StationGateDto,
  StationSummaryDto,
} from '@metroai/contracts';
import type { GeoPoint } from '@metroai/domain';

export type RouteFilterMode = 'best' | 'fastest' | 'fewer_changes';

export interface LineBadgeStyle {
  readonly bg: string;
  readonly text: string;
  readonly stripe: string;
  readonly label: string;
}

const KNOWN_LINE_COLORS: Readonly<
  Record<string, { readonly bg: string; readonly text: string; readonly stripe: string }>
> = {
  pink: { bg: '#FCE7F3', text: '#BE185D', stripe: '#EC4899' },
  blue: { bg: '#DBEAFE', text: '#1D4ED8', stripe: '#2563EB' },
  yellow: { bg: '#FEF3C7', text: '#A16207', stripe: '#EAB308' },
  red: { bg: '#FEE2E2', text: '#B91C1C', stripe: '#DC2626' },
  green: { bg: '#DCFCE7', text: '#15803D', stripe: '#16A34A' },
  violet: { bg: '#EDE9FE', text: '#6D28D9', stripe: '#7C3AED' },
  purple: { bg: '#EDE9FE', text: '#6D28D9', stripe: '#7C3AED' },
  magenta: { bg: '#FAE8FF', text: '#A21CAF', stripe: '#C026D3' },
  orange: { bg: '#FFEDD5', text: '#C2410C', stripe: '#EA580C' },
  airport: { bg: '#FFEDD5', text: '#C2410C', stripe: '#EA580C' },
  aqua: { bg: '#CFFAFE', text: '#0E7490', stripe: '#06B6D4' },
  teal: { bg: '#CCFBF1', text: '#0F766E', stripe: '#14B8A6' },
  grey: { bg: '#F1F5F9', text: '#334155', stripe: '#64748B' },
  silver: { bg: '#F1F5F9', text: '#334155', stripe: '#64748B' },
  rapid: { bg: '#E0F2FE', text: '#0369A1', stripe: '#0284C7' },
};

/**
 * Resolves a high-contrast pill style and human-readable line label from optional
 * operator color hex + line name/ID.
 */
export function getLineBadgeStyle(
  lineId: string | null,
  overrideName?: string | null,
  overrideColorHex?: string | null,
): LineBadgeStyle {
  if (!lineId) {
    return { bg: '#E2E8F0', text: '#334155', stripe: '#64748B', label: 'Walk' };
  }

  const labelCandidate = (overrideName?.trim() || lineId)
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();

  const searchBlob = `${lineId} ${overrideName ?? ''}`.toLowerCase();
  const matchedKey = Object.keys(KNOWN_LINE_COLORS).find((key) => searchBlob.includes(key));
  const namedPalette = matchedKey ? KNOWN_LINE_COLORS[matchedKey] : undefined;

  const validOverrideHex =
    overrideColorHex &&
    /^#[0-9a-fA-F]{6}$/.test(overrideColorHex.trim()) &&
    overrideColorHex.trim().toUpperCase() !== '#0A47C2'
      ? overrideColorHex.trim()
      : undefined;

  const stripe = namedPalette?.stripe ?? validOverrideHex ?? '#0A47C2';
  const bg = namedPalette?.bg ?? (validOverrideHex ? `${validOverrideHex}20` : '#E2ECFF');
  const text = namedPalette?.text ?? validOverrideHex ?? '#0A47C2';

  const label = labelCandidate.toLowerCase().includes('line')
    ? labelCandidate
    : `${labelCandidate} Line`;

  return {
    bg,
    text,
    stripe,
    label,
  };
}

/**
 * Sorts backend journey options according to passenger filter preference
 * without modifying server estimates or provenance.
 */
export function sortJourneyOptions(
  options: readonly JourneyOptionDto[],
  mode: RouteFilterMode,
): JourneyOptionDto[] {
  const copy = [...options];
  if (mode === 'fastest') {
    return copy.sort((a, b) => a.totalEstimatedMinutes - b.totalEstimatedMinutes);
  }
  if (mode === 'fewer_changes') {
    return copy.sort(
      (a, b) =>
        a.interchangeCount - b.interchangeCount ||
        a.totalEstimatedMinutes - b.totalEstimatedMinutes,
    );
  }
  return copy.sort(
    (a, b) =>
      a.totalEstimatedMinutes +
      a.interchangeCount * 4 -
      (b.totalEstimatedMinutes + b.interchangeCount * 4),
  );
}

/**
 * Computes total stops across metro legs in a journey option.
 */
export function getRouteTotalStops(option: JourneyOptionDto): number {
  return option.legs.reduce((sum, leg) => sum + (leg.mode === 'metro' ? leg.stopCount : 0), 0);
}

/**
 * Formats an internal station ID slug (e.g. `delhi-ncr:dabri-mor`) into a clean
 * human-readable station label when the full station record has not yet loaded.
 */
export function formatStationSlugName(stationId: string): string {
  const trimmed = stationId.trim();
  if (!trimmed) return '';
  const withoutCity = trimmed.includes(':') ? (trimmed.split(':')[1] ?? trimmed) : trimmed;
  return withoutCity
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();
}

/**
 * Formats distance in meters into compact m / km display.
 */
export function formatDistanceCompact(distanceMeters: number): string {
  if (distanceMeters < 1000) {
    return `${Math.round(distanceMeters)} m`;
  }
  return `${(distanceMeters / 1000).toFixed(1)} km`;
}

/**
 * Maps current hour (0-23) to localized greeting key.
 */
export function getGreetingKeyForHour(
  hour: number,
): 'homeGreetingMorning' | 'homeGreetingAfternoon' | 'homeGreetingEvening' {
  if (hour >= 5 && hour < 12) return 'homeGreetingMorning';
  if (hour >= 12 && hour < 17) return 'homeGreetingAfternoon';
  return 'homeGreetingEvening';
}

export interface CommuterProgressInput {
  readonly hasCompletedOnboarding: boolean;
  readonly hasHomeStation: boolean;
  readonly hasOfficeStation: boolean;
  readonly routesPlannedCount: number;
  readonly savedRoutesCount: number;
  readonly journeysStartedCount: number;
}

export interface CommuterProgressStats {
  readonly xp: number;
  readonly level: number;
  readonly title: string;
  readonly nextLevelXp: number;
  readonly progressRatio: number;
}

/**
 * Computes commuter readiness/explorer progress purely from real user actions
 * (never from fabricated trips or fake transit telemetry).
 */
export function computeCommuterProgress(input: CommuterProgressInput): CommuterProgressStats {
  const xp =
    (input.hasCompletedOnboarding ? 20 : 0) +
    (input.hasHomeStation ? 15 : 0) +
    (input.hasOfficeStation ? 15 : 0) +
    Math.min(input.routesPlannedCount, 20) * 10 +
    Math.min(input.savedRoutesCount, 10) * 10 +
    Math.min(input.journeysStartedCount, 20) * 25;

  if (xp < 40) {
    return {
      xp,
      level: 1,
      title: 'Metro Starter',
      nextLevelXp: 40,
      progressRatio: Math.max(0.08, xp / 40),
    };
  }
  if (xp < 100) {
    return {
      xp,
      level: 2,
      title: 'Route Explorer',
      nextLevelXp: 100,
      progressRatio: (xp - 40) / 60,
    };
  }
  if (xp < 200) {
    return {
      xp,
      level: 3,
      title: 'City Commuter',
      nextLevelXp: 200,
      progressRatio: (xp - 100) / 100,
    };
  }
  return {
    xp,
    level: 4,
    title: 'Transit Pro',
    nextLevelXp: xp,
    progressRatio: 1,
  };
}

export interface SpeedTelemetry {
  readonly speedKmh: number | null;
  readonly label: string;
  readonly isReliable: boolean;
}

/**
 * Converts OS GPS speed (m/s) into km/h, marking negative/null values explicitly unavailable
 * (common inside underground metro tunnels).
 */
export function formatSpeedKmh(speedMetersPerSec: number | null | undefined): SpeedTelemetry {
  if (
    speedMetersPerSec === null ||
    speedMetersPerSec === undefined ||
    !Number.isFinite(speedMetersPerSec) ||
    speedMetersPerSec < 0
  ) {
    return {
      speedKmh: null,
      label: 'GPS unavailable',
      isReliable: false,
    };
  }
  const kmh = Math.round(speedMetersPerSec * 3.6);
  return {
    speedKmh: kmh,
    label: `${kmh} km/h`,
    isReliable: true,
  };
}

export function haversineDistanceMeters(a: GeoPoint, b: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6_371_000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface TrackedRouteStop {
  readonly key: string;
  readonly legIndex: number;
  readonly legMode: 'metro' | 'interchange_walk';
  readonly lineId: string | null;
  readonly lineName: string | null;
  readonly lineColorHex: string | null;
  readonly towards: string | null;
  readonly stationId: string;
  readonly name: string;
  readonly location: GeoPoint;
  readonly cumulativeRouteMinutes: number;
  readonly estimatedDwellSeconds: number;
  readonly gates: readonly StationGateDto[];
  readonly isInterchangeHere: boolean;
  readonly transferToLineId: string | null;
  readonly transferToLineName: string | null;
  readonly transferToLineColorHex: string | null;
  readonly transferToTowards: string | null;
  readonly transferWalkMinutes: number;
}

export interface LiveJourneyMatchState {
  readonly timelineStops: readonly TrackedRouteStop[];
  readonly currentStopIndex: number | null;
  readonly currentStop: TrackedRouteStop | null;
  readonly nextStop: TrackedRouteStop | null;
  readonly upcomingInterchange: TrackedRouteStop | null;
  readonly isApproachingInterchange: boolean;
  readonly distanceToCurrentMeters: number | null;
  readonly inferenceConfidence: 'user_confirmed' | 'estimated' | 'unavailable';
  readonly remainingStopsCount: number;
  readonly remainingMinutesEstimate: number;
  readonly destinationEtaClock: string;
  readonly nextStopEtaMinutes: number | null;
}

/**
 * Computes flattened live route stops plus current/next/interchange state using either
 * explicit passenger confirmation or nearest GPS station proximity (honoring underground dropouts).
 */
export function matchLiveJourneyProgress(params: {
  readonly option: JourneyOptionDto;
  readonly userCoords: GeoPoint | null;
  readonly manualStationId?: string | null;
  readonly nowMs?: number;
}): LiveJourneyMatchState {
  const { option, userCoords, manualStationId } = params;
  const nowMs = params.nowMs ?? Date.now();
  const timelineStops: TrackedRouteStop[] = [];
  let accumulatedOffset = 0;

  option.legs.forEach((leg, legIndex) => {
    const nextLeg = option.legs[legIndex + 1];
    const afterWalkLeg =
      nextLeg?.mode === 'interchange_walk' ? option.legs[legIndex + 2] : undefined;

    if (leg.mode === 'interchange_walk') {
      accumulatedOffset += leg.estimatedMinutes;
      return;
    }

    const rawStops =
      leg.stops && leg.stops.length > 0
        ? leg.stops
        : [
            {
              stationId: leg.fromStationId,
              name: leg.fromStationName,
              location: { lat: 0, lng: 0 },
              cumulativeMinutes: 0,
              estimatedDwellSeconds: 0,
              stepFreeAccess: option.stepFreeVerified,
            },
            {
              stationId: leg.toStationId,
              name: leg.toStationName,
              location: { lat: 0, lng: 0 },
              cumulativeMinutes: leg.estimatedMinutes,
              estimatedDwellSeconds: 25,
              stepFreeAccess: option.stepFreeVerified,
            },
          ];

    rawStops.forEach((stop, stopIdx) => {
      const isLastInLeg = stopIdx === rawStops.length - 1;
      const isInterchangeHere = Boolean(isLastInLeg && nextLeg?.mode === 'interchange_walk');

      // Avoid duplicating the transfer station row between consecutive metro legs;
      // the ending stop of the incoming leg carries the interchange metadata.
      if (stopIdx === 0 && timelineStops.length > 0) {
        return;
      }

      timelineStops.push({
        key: `${leg.legId}:${stop.stationId}:${stopIdx}`,
        legIndex,
        legMode: leg.mode,
        lineId: leg.lineId,
        lineName: leg.lineName ?? null,
        lineColorHex: leg.lineColorHex ?? null,
        towards: leg.towards ?? leg.toStationName,
        stationId: stop.stationId,
        name: stop.name,
        location: stop.location,
        cumulativeRouteMinutes: Math.round((accumulatedOffset + stop.cumulativeMinutes) * 10) / 10,
        estimatedDwellSeconds: stop.estimatedDwellSeconds,
        gates: stop.gates ?? [],
        isInterchangeHere,
        transferToLineId: isInterchangeHere ? (afterWalkLeg?.lineId ?? null) : null,
        transferToLineName: isInterchangeHere ? (afterWalkLeg?.lineName ?? null) : null,
        transferToLineColorHex: isInterchangeHere ? (afterWalkLeg?.lineColorHex ?? null) : null,
        transferToTowards: isInterchangeHere
          ? (afterWalkLeg?.towards ?? afterWalkLeg?.toStationName ?? null)
          : null,
        transferWalkMinutes: isInterchangeHere ? (nextLeg?.estimatedMinutes ?? 3) : 0,
      });
    });

    accumulatedOffset += leg.estimatedMinutes;
  });

  let currentStopIndex: number | null = null;
  let distanceToCurrentMeters: number | null = null;
  let inferenceConfidence: 'user_confirmed' | 'estimated' | 'unavailable' = 'unavailable';

  if (manualStationId) {
    const manualIdx = timelineStops.findIndex((s) => s.stationId === manualStationId);
    if (manualIdx >= 0) {
      currentStopIndex = manualIdx;
      inferenceConfidence = 'user_confirmed';
      const target = timelineStops[manualIdx];
      if (target && userCoords && (target.location.lat !== 0 || target.location.lng !== 0)) {
        distanceToCurrentMeters = Math.round(haversineDistanceMeters(userCoords, target.location));
      }
    }
  }

  if (currentStopIndex === null && userCoords) {
    let bestIdx = -1;
    let bestDist = Number.POSITIVE_INFINITY;
    timelineStops.forEach((st, idx) => {
      if (st.location.lat === 0 && st.location.lng === 0) return;
      const dist = haversineDistanceMeters(userCoords, st.location);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    });
    if (bestIdx >= 0 && bestDist <= 2500) {
      currentStopIndex = bestIdx;
      distanceToCurrentMeters = Math.round(bestDist);
      inferenceConfidence = 'estimated';
    }
  }

  const resolvedIndex = currentStopIndex ?? 0;
  const currentStop = currentStopIndex !== null ? (timelineStops[currentStopIndex] ?? null) : null;
  const nextStop =
    currentStopIndex !== null
      ? (timelineStops[currentStopIndex + 1] ?? null)
      : (timelineStops[1] ?? null);

  const upcomingInterchange =
    timelineStops.slice(resolvedIndex).find((s) => s.isInterchangeHere) ?? null;

  const upcomingInterchangeIdx = upcomingInterchange
    ? timelineStops.findIndex((s) => s.key === upcomingInterchange.key)
    : -1;

  const distanceToUpcomingInterchangeMeters =
    userCoords &&
    upcomingInterchange &&
    (upcomingInterchange.location.lat !== 0 || upcomingInterchange.location.lng !== 0)
      ? Math.round(haversineDistanceMeters(userCoords, upcomingInterchange.location))
      : null;

  const isApproachingInterchange =
    upcomingInterchangeIdx >= 0 &&
    ((currentStopIndex !== null &&
      upcomingInterchangeIdx - currentStopIndex <= 1 &&
      (upcomingInterchangeIdx === currentStopIndex ||
        (distanceToCurrentMeters !== null && distanceToCurrentMeters <= 550))) ||
      (distanceToUpcomingInterchangeMeters !== null && distanceToUpcomingInterchangeMeters <= 550));

  const remainingStopsCount = Math.max(0, timelineStops.length - 1 - (currentStopIndex ?? 0));
  const completedMinutes = currentStop?.cumulativeRouteMinutes ?? 0;
  const remainingMinutesEstimate = Math.max(
    0,
    Math.round((option.totalEstimatedMinutes - completedMinutes) * 10) / 10,
  );
  const etaDate = new Date(nowMs + remainingMinutesEstimate * 60_000);
  const hours = etaDate.getHours();
  const mins = etaDate.getMinutes();
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  const destinationEtaClock = `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${ampm}`;

  const nextStopEtaMinutes =
    nextStop && currentStop
      ? Math.max(
          1,
          Math.round((nextStop.cumulativeRouteMinutes - currentStop.cumulativeRouteMinutes) * 10) /
            10,
        )
      : nextStop
        ? nextStop.cumulativeRouteMinutes
        : null;

  return {
    timelineStops,
    currentStopIndex,
    currentStop,
    nextStop,
    upcomingInterchange,
    isApproachingInterchange,
    distanceToCurrentMeters,
    inferenceConfidence,
    remainingStopsCount,
    remainingMinutesEstimate,
    destinationEtaClock,
    nextStopEtaMinutes,
  };
}

export type StopProgressStatus = 'reached' | 'current' | 'upcoming';

export interface RouteStopProgressLookup {
  readonly hasTrackedPosition: boolean;
  readonly getStopStatus: (legIndex: number, stationId: string) => StopProgressStatus;
  readonly getLegBannerStatus: (legIndex: number) => StopProgressStatus;
}

/**
 * Resolves whether each stop and interchange leg along a journey has been
 * reached (rendered in the line's official color), is active, or is still
 * ahead/unreached (rendered in grey).
 */
export function computeRouteStopStatuses(
  option: JourneyOptionDto,
  currentStationId: string | null | undefined,
): RouteStopProgressLookup {
  const orderedStationIds: string[] = [];
  for (const leg of option.legs) {
    if (leg.mode !== 'metro') continue;
    const stops = leg.stops ?? [];
    if (stops.length > 0) {
      for (const s of stops) {
        if (orderedStationIds[orderedStationIds.length - 1] !== s.stationId) {
          orderedStationIds.push(s.stationId);
        }
      }
    } else {
      if (orderedStationIds[orderedStationIds.length - 1] !== leg.fromStationId) {
        orderedStationIds.push(leg.fromStationId);
      }
      if (orderedStationIds[orderedStationIds.length - 1] !== leg.toStationId) {
        orderedStationIds.push(leg.toStationId);
      }
    }
  }

  const currentIdx = currentStationId ? orderedStationIds.indexOf(currentStationId) : -1;
  const hasTrackedPosition = currentIdx >= 0;

  const stopOrderByStationId = new Map<string, number>();
  orderedStationIds.forEach((id, idx) => {
    stopOrderByStationId.set(id, idx);
  });

  return {
    hasTrackedPosition,
    getStopStatus(legIndex: number, stationId: string): StopProgressStatus {
      if (!hasTrackedPosition) return 'upcoming';
      const idx = stopOrderByStationId.get(stationId) ?? -1;
      if (idx < 0) return 'upcoming';
      // Keep the shared transfer station highlighted cleanly for both touching legs
      void legIndex;
      if (idx < currentIdx) return 'reached';
      if (idx === currentIdx) return 'current';
      return 'upcoming';
    },
    getLegBannerStatus(legIndex: number): StopProgressStatus {
      if (!hasTrackedPosition) return 'upcoming';
      const leg = option.legs[legIndex];
      if (!leg) return 'upcoming';
      const firstStopId = leg.stops?.[0]?.stationId ?? leg.fromStationId;
      const lastStopId =
        leg.stops && leg.stops.length > 0
          ? (leg.stops[leg.stops.length - 1]?.stationId ?? leg.toStationId)
          : leg.toStationId;
      const startIdx = stopOrderByStationId.get(firstStopId) ?? -1;
      const endIdx = stopOrderByStationId.get(lastStopId) ?? -1;
      if (startIdx < 0) return 'upcoming';
      if (endIdx >= 0 && currentIdx > endIdx) return 'reached';
      if (currentIdx >= startIdx) return 'current';
      return 'upcoming';
    },
  };
}

export type MetroServiceState = 'running' | 'closing_soon' | 'closed';

export interface MetroServiceStatus {
  readonly state: MetroServiceState;
  readonly badgeLabel: string;
  readonly headline: string;
  readonly detail: string;
  readonly countdownLabel: string;
  readonly firstTrainTime: string;
  readonly lastTrainTime: string;
  readonly firstTrain12h: string;
  readonly lastTrain12h: string;
  readonly currentClock12h: string;
}

function parseHhMmToMinutes(value: string | null | undefined, fallbackMinutes: number): number {
  if (!value) return fallbackMinutes;
  const match = /^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i.exec(value.trim());
  if (!match) return fallbackMinutes;
  const rawHour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isFinite(rawHour) || !Number.isFinite(minute) || minute < 0 || minute > 59) {
    return fallbackMinutes;
  }
  const meridiem = match[3]?.toUpperCase();
  let hour = rawHour === 24 ? 0 : rawHour;
  if (meridiem === 'AM') {
    hour = hour === 12 ? 0 : hour;
  } else if (meridiem === 'PM') {
    hour = hour < 12 ? hour + 12 : hour;
  }
  if (hour < 0 || hour > 23) return fallbackMinutes;
  return hour * 60 + minute;
}

/**
 * Formats 24-hour `HH:MM` (or minute offset 0-1439) to concise 12-hour clock (`6:00 AM`).
 */
export function formatClock12hFromMinutes(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(normalized / 60);
  const mm = normalized % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mm).padStart(2, '0')} ${suffix}`;
}

function formatDurationCompact(totalMinutes: number): string {
  const clamped = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(clamped / 60);
  const mins = clamped % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

function readLocalClockMinutes(now: Date, timeZone: string): number {
  try {
    const formatted = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now);
    const parsed = parseHhMmToMinutes(formatted, -1);
    if (parsed >= 0) return parsed;
  } catch {
    // Fallback to device local time if Intl timezone identifier is unavailable.
  }
  return now.getHours() * 60 + now.getMinutes();
}

/**
 * Evaluates live Metro operating status (`running` / `closing_soon` / `closed`) against
 * the line or city's static GTFS first/last train bounds in city local timezone.
 * Clearly distinguishes static schedule estimates from live operator PIS feeds.
 */
export function evaluateMetroServiceStatus(params?: {
  readonly firstTrainTime?: string | null;
  readonly lastTrainTime?: string | null;
  readonly now?: Date;
  readonly timeZone?: string;
}): MetroServiceStatus {
  const firstTrainTime = params?.firstTrainTime?.trim() || '06:00';
  const lastTrainTime = params?.lastTrainTime?.trim() || '23:00';
  const firstMin = parseHhMmToMinutes(firstTrainTime, 6 * 60);
  const lastMin = parseHhMmToMinutes(lastTrainTime, 23 * 60);
  const nowMinutes = readLocalClockMinutes(
    params?.now ?? new Date(),
    params?.timeZone ?? 'Asia/Kolkata',
  );

  const firstTrain12h = formatClock12hFromMinutes(firstMin);
  const lastTrain12h = formatClock12hFromMinutes(lastMin);
  const currentClock12h = formatClock12hFromMinutes(nowMinutes);

  const wrapsMidnight = lastMin < firstMin;
  const isActive = wrapsMidnight
    ? nowMinutes >= firstMin || nowMinutes <= lastMin
    : nowMinutes >= firstMin && nowMinutes <= lastMin;

  if (isActive) {
    const minutesUntilClose = wrapsMidnight
      ? nowMinutes <= lastMin
        ? lastMin - nowMinutes
        : 1440 - nowMinutes + lastMin
      : lastMin - nowMinutes;

    if (minutesUntilClose <= 35) {
      return {
        state: 'closing_soon',
        badgeLabel: 'Closing Soon',
        headline: `Last metro at ${lastTrain12h} (Closes in ${formatDurationCompact(minutesUntilClose)})`,
        detail: `Hours: ${firstTrain12h} – ${lastTrain12h} · Board soon or verify last train at station.`,
        countdownLabel: `Closes in ${formatDurationCompact(minutesUntilClose)}`,
        firstTrainTime,
        lastTrainTime,
        firstTrain12h,
        lastTrain12h,
        currentClock12h,
      };
    }

    return {
      state: 'running',
      badgeLabel: 'Metro Running',
      headline: `Trains running now · Till ${lastTrain12h}`,
      detail: `Service hours: ${firstTrain12h} – ${lastTrain12h} (Schedule est.)`,
      countdownLabel: `Till ${lastTrain12h}`,
      firstTrainTime,
      lastTrainTime,
      firstTrain12h,
      lastTrain12h,
      currentClock12h,
    };
  }

  const minutesUntilOpen = wrapsMidnight
    ? firstMin - nowMinutes
    : nowMinutes < firstMin
      ? firstMin - nowMinutes
      : 1440 - nowMinutes + firstMin;
  const inDuration = formatDurationCompact(minutesUntilOpen);

  return {
    state: 'closed',
    badgeLabel: 'Metro Closed',
    headline: `Closed now · Next Metro at ${firstTrain12h} (in ${inDuration})`,
    detail: `Service hours: ${firstTrain12h} – ${lastTrain12h} · Route shown is planned for morning departure.`,
    countdownLabel: `Starts in ${inDuration}`,
    firstTrainTime,
    lastTrainTime,
    firstTrain12h,
    lastTrain12h,
    currentClock12h,
  };
}

export interface ProjectedMapPoint {
  readonly x: number;
  readonly y: number;
}

function isValidGeoPoint(pt: GeoPoint | null | undefined): pt is GeoPoint {
  return Boolean(
    pt &&
    Number.isFinite(pt.lat) &&
    Number.isFinite(pt.lng) &&
    (Math.abs(pt.lat) > 0.001 || Math.abs(pt.lng) > 0.001),
  );
}

/**
 * Projects geographic coordinates (stops + live user GPS) into bounded SVG map coordinates
 * while preserving geographic aspect ratio around mean latitude.
 */
export function projectGeoPointsToViewport(
  points: readonly (GeoPoint | null | undefined)[],
  width = 340,
  height = 216,
  padX = 30,
  padY = 28,
): (ProjectedMapPoint | null)[] {
  const valid = points.filter(isValidGeoPoint);
  const firstValid = valid[0];
  if (!firstValid) {
    return points.map(() => null);
  }

  let minLat = firstValid.lat;
  let maxLat = firstValid.lat;
  let minLng = firstValid.lng;
  let maxLng = firstValid.lng;
  for (const pt of valid) {
    if (pt.lat < minLat) minLat = pt.lat;
    if (pt.lat > maxLat) maxLat = pt.lat;
    if (pt.lng < minLng) minLng = pt.lng;
    if (pt.lng > maxLng) maxLng = pt.lng;
  }

  const midLatRad = (((minLat + maxLat) / 2) * Math.PI) / 180;
  const lngScale = Math.max(0.35, Math.cos(midLatRad));

  const spanX = Math.max(0.006, (maxLng - minLng) * lngScale);
  const spanY = Math.max(0.006, maxLat - minLat);
  const usableW = Math.max(40, width - padX * 2);
  const usableH = Math.max(40, height - padY * 2);
  const uniformScale = Math.min(usableW / spanX, usableH / spanY);

  const projectedSpanX = spanX * uniformScale;
  const projectedSpanY = spanY * uniformScale;
  const offsetX = padX + (usableW - projectedSpanX) / 2;
  const offsetY = padY + (usableH - projectedSpanY) / 2;
  const centerLng = (minLng + maxLng) / 2;
  const centerLat = (minLat + maxLat) / 2;

  return points.map((pt) => {
    if (!isValidGeoPoint(pt)) return null;
    const x =
      width / 2 +
      (pt.lng - centerLng) * lngScale * uniformScale +
      (offsetX - padX - (usableW - projectedSpanX) / 2);
    const y =
      height / 2 -
      (pt.lat - centerLat) * uniformScale +
      (offsetY - padY - (usableH - projectedSpanY) / 2);
    return {
      x: Math.round(Math.max(16, Math.min(width - 16, x)) * 10) / 10,
      y: Math.round(Math.max(16, Math.min(height - 16, y)) * 10) / 10,
    };
  });
}

export interface LegPlatformDisplay {
  readonly label: string;
  readonly shortLabel: string;
  readonly isEstimated: boolean;
}

/**
 * Resolves the boarding platform badge for a metro leg using verified operator
 * assignments first, or deterministic directional numbering matching static GTFS schedules.
 */
export function resolveLegPlatformDisplay(
  leg: JourneyLegDto | null | undefined,
  stations?: readonly StationSummaryDto[],
): LegPlatformDisplay {
  if (!leg) {
    return { label: 'Platform Est.', shortLabel: 'PF 1 (Est.)', isEstimated: true };
  }
  const verified = leg.platformAssignment.value?.trim();
  if (verified) {
    const clean = /^pf\b|^platform\b/i.test(verified) ? verified : `PF ${verified}`;
    return {
      label: clean,
      shortLabel: clean,
      isEstimated: leg.platformAssignment.provenance.confidence !== 'verified',
    };
  }

  const fromStation = stations?.find((s) => s.stationId === leg.fromStationId);
  const lineIndex =
    leg.lineId && fromStation?.lineIds ? Math.max(0, fromStation.lineIds.indexOf(leg.lineId)) : 0;

  const firstStop = leg.stops?.[0];
  const nextStop = leg.stops?.[1] ?? leg.stops?.[leg.stops.length - 1];
  const dLat = firstStop && nextStop ? nextStop.location.lat - firstStop.location.lat : 0;
  const dLng = firstStop && nextStop ? nextStop.location.lng - firstStop.location.lng : 0;
  const directionSlot = dLat + dLng >= 0 ? 1 : 2;
  const pfNum = lineIndex * 2 + directionSlot;

  return {
    label: `PF ${pfNum} (Est.)`,
    shortLabel: `PF ${pfNum} (Est.)`,
    isEstimated: true,
  };
}

export interface SlippyMapTile {
  readonly key: string;
  readonly zoom: number;
  readonly tileX: number;
  readonly tileY: number;
  readonly left: number;
  readonly top: number;
  readonly url: string;
}

export interface SlippyMapLayout {
  readonly zoom: number;
  readonly center: GeoPoint | null;
  readonly tiles: readonly SlippyMapTile[];
  readonly points: readonly (ProjectedMapPoint | null)[];
}

function lngToWorldX(lng: number, zoom: number): number {
  return ((lng + 180) / 360) * 256 * Math.pow(2, zoom);
}

function latToWorldY(lat: number, zoom: number): number {
  const clamped = Math.max(-85, Math.min(85, lat));
  const sinLat = Math.sin((clamped * Math.PI) / 180);
  const ratio = 0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI);
  return ratio * 256 * Math.pow(2, zoom);
}

export function worldXToLng(worldX: number, zoom: number): number {
  return (worldX / (256 * Math.pow(2, zoom))) * 360 - 180;
}

export function worldYToLat(worldY: number, zoom: number): number {
  const n = Math.PI - (2 * Math.PI * worldY) / (256 * Math.pow(2, zoom));
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return Math.max(-85, Math.min(85, lat));
}

export function shiftGeoCenterByPixels(
  center: GeoPoint,
  dxPixels: number,
  dyPixels: number,
  zoom: number,
): GeoPoint {
  const nextWorldX = lngToWorldX(center.lng, zoom) - dxPixels;
  const nextWorldY = latToWorldY(center.lat, zoom) - dyPixels;
  return {
    lat: worldYToLat(nextWorldY, zoom),
    lng: worldXToLng(nextWorldX, zoom),
  };
}

/**
 * Computes Web Mercator raster tiles + exact pixel coordinates for key-free public street maps
 * (ArcGIS World Street / Dark Gray Canvas) with zero API key requirement.
 */
export function computeSlippyMapLayout(params: {
  readonly points: readonly (GeoPoint | null | undefined)[];
  readonly width: number;
  readonly height: number;
  readonly dark?: boolean;
  readonly centerOverride?: GeoPoint | null;
  readonly fixedZoom?: number;
}): SlippyMapLayout {
  const { width, height, dark = false, centerOverride, fixedZoom } = params;
  const hasCenterOverride = isValidGeoPoint(centerOverride);
  const valid = params.points.filter(isValidGeoPoint);
  if (valid.length === 0 && !hasCenterOverride) {
    return {
      zoom: 12,
      center: null,
      tiles: [],
      points: params.points.map(() => null),
    };
  }

  let chosenZoom = fixedZoom ?? 14;
  let centerWorldX: number;
  let centerWorldY: number;

  if (hasCenterOverride) {
    chosenZoom = Math.max(10, Math.min(18, Math.round(fixedZoom ?? 14)));
    centerWorldX = lngToWorldX(centerOverride.lng, chosenZoom);
    centerWorldY = latToWorldY(centerOverride.lat, chosenZoom);
  } else {
    const first = valid[0];
    if (!first) {
      return {
        zoom: 12,
        center: null,
        tiles: [],
        points: params.points.map(() => null),
      };
    }
    let minLat = first.lat;
    let maxLat = first.lat;
    let minLng = first.lng;
    let maxLng = first.lng;
    for (const pt of valid) {
      if (pt.lat < minLat) minLat = pt.lat;
      if (pt.lat > maxLat) maxLat = pt.lat;
      if (pt.lng < minLng) minLng = pt.lng;
      if (pt.lng > maxLng) maxLng = pt.lng;
    }

    if (fixedZoom !== undefined) {
      chosenZoom = Math.max(10, Math.min(18, Math.round(fixedZoom)));
    } else if (valid.length > 1) {
      const usableW = Math.max(80, width - 76);
      const usableH = Math.max(80, height - 76);
      for (let z = 15; z >= 10; z--) {
        const spanX = lngToWorldX(maxLng, z) - lngToWorldX(minLng, z);
        const spanY = latToWorldY(minLat, z) - latToWorldY(maxLat, z);
        if (spanX <= usableW && spanY <= usableH) {
          chosenZoom = z;
          break;
        }
        chosenZoom = z;
      }
    }

    centerWorldX = (lngToWorldX(minLng, chosenZoom) + lngToWorldX(maxLng, chosenZoom)) / 2;
    centerWorldY = (latToWorldY(maxLat, chosenZoom) + latToWorldY(minLat, chosenZoom)) / 2;
  }

  const originX = centerWorldX - width / 2;
  const originY = centerWorldY - height / 2;

  const maxTileIdx = Math.pow(2, chosenZoom) - 1;
  const txStart = Math.max(0, Math.floor(originX / 256));
  const txEnd = Math.min(maxTileIdx, Math.floor((originX + width) / 256));
  const tyStart = Math.max(0, Math.floor(originY / 256));
  const tyEnd = Math.min(maxTileIdx, Math.floor((originY + height) / 256));

  const tiles: SlippyMapTile[] = [];
  for (let tx = txStart; tx <= txEnd; tx++) {
    for (let ty = tyStart; ty <= tyEnd; ty++) {
      const url = dark
        ? `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/${chosenZoom}/${ty}/${tx}`
        : `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${chosenZoom}/${ty}/${tx}`;
      tiles.push({
        key: `${chosenZoom}-${tx}-${ty}`,
        zoom: chosenZoom,
        tileX: tx,
        tileY: ty,
        left: Math.round(tx * 256 - originX),
        top: Math.round(ty * 256 - originY),
        url,
      });
    }
  }

  const projected = params.points.map((pt) => {
    if (!isValidGeoPoint(pt)) return null;
    return {
      x: Math.round((lngToWorldX(pt.lng, chosenZoom) - originX) * 10) / 10,
      y: Math.round((latToWorldY(pt.lat, chosenZoom) - originY) * 10) / 10,
    };
  });

  return {
    zoom: chosenZoom,
    center: {
      lat: worldYToLat(centerWorldY, chosenZoom),
      lng: worldXToLng(centerWorldX, chosenZoom),
    },
    tiles,
    points: projected,
  };
}
