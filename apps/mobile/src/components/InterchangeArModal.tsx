import { Ionicons } from '@expo/vector-icons';
import { IndoorRouteResponseSchema, type IndoorRouteResponse } from '@metroai/contracts';
import type { SupportedLocale } from '@metroai/domain';
import { useQuery } from '@tanstack/react-query';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, G, Line, Polygon, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import {
  buildIndoorShortestPathPlan,
  computeLiveWalkTracking,
  getStepTextByLocale,
  splitPolylineByProgress,
  type FloorplanStep,
  type IndoorGuideMode,
  type InterchangeGuideTarget,
  type LatLngPoint,
} from '../features/indoor/shortest-path-map';
import {
  computeSlippyMapLayout,
  formatDistanceCompact,
  getLineBadgeStyle,
  haversineDistanceMeters,
  matchLiveJourneyProgress,
  shiftGeoCenterByPixels,
  type TrackedRouteStop,
} from '../features/journey/route-helpers';
import { useStationSchedule } from '../features/stations/useStationSchedule';
import { createDefaultApiClient } from '../services/api-client';
import { expoPermissionAdapter } from '../services/permissions-adapter';
import { speakGuidance, stopVoiceGuidance } from '../services/voice-guidance';
import { useSessionStore } from '../state/session-store';
import { useIsDarkMode, useThemeColors } from '../theme/ThemeProvider';
import { layout, radii, spacing } from '../theme/tokens';
import { StationGatesCard } from './StationGatesCard';

export type { InterchangeGuideTarget };

const indoorClient = createDefaultApiClient(2500);

function getTurnIcon(turnType: FloorplanStep['turnType']): keyof typeof Ionicons.glyphMap {
  switch (turnType) {
    case 'left':
      return 'arrow-undo';
    case 'right':
      return 'arrow-redo';
    case 'escalator':
    case 'lift':
      return 'swap-vertical';
    case 'cab':
      return 'car-sport-outline';
    case 'board':
      return 'train-outline';
    default:
      return 'arrow-up';
  }
}

export function InterchangeArModal({
  visible,
  target,
  locale,
  voiceEnabled,
  onToggleVoice,
  onClose,
}: {
  readonly visible: boolean;
  readonly target: InterchangeGuideTarget | null;
  readonly locale: SupportedLocale;
  readonly voiceEnabled: boolean;
  readonly onToggleVoice: () => void;
  readonly onClose: () => void;
}) {
  const colors = useThemeColors();
  const isDark = useIsDarkMode();
  const cityCode = useSessionStore((s) => s.selectedCityCode);
  const requireStepFree = useSessionStore((s) => s.requireStepFree);
  const lastKnownCoords = useSessionStore((s) => s.lastKnownCoords);
  const setLastKnownCoords = useSessionStore((s) => s.setLastKnownCoords);
  const activeJourneyOption = useSessionStore((s) => s.activeJourneyOption);
  const selectedRouteOption = useSessionStore((s) => s.selectedRouteOption);
  const userConfirmedStationId = useSessionStore((s) => s.userConfirmedStationId);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [viewMode, setViewMode] = useState<'2d' | 'ar'>('2d');
  const [guideMode, setGuideMode] = useState<IndoorGuideMode>('transfer_or_exit');
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [autoVoiceWalk, setAutoVoiceWalk] = useState(true);
  const [headingDeg, setHeadingDeg] = useState<number | null>(null);
  const [gpsAccuracyMeters, setGpsAccuracyMeters] = useState<number | null>(null);
  const [mapIs3D, setMapIs3D] = useState(false);
  const [mapLayerStreet, setMapLayerStreet] = useState(true);
  const [heroMapWidth, setHeroMapWidth] = useState(390);
  const [liveZoom, setLiveZoom] = useState(14);
  const [streetPanCenter, setStreetPanCenter] = useState<LatLngPoint | null>(null);
  const [mapPan, setMapPan] = useState({ x: 0, y: 0 });
  const [mapScale, setMapScale] = useState(1);
  const [walkStartCoords, setWalkStartCoords] = useState<LatLngPoint | null>(null);
  const [walkTrail, setWalkTrail] = useState<LatLngPoint[]>([]);
  const [manualStartUnlocked, setManualStartUnlocked] = useState(false);
  const lastOffRouteVoiceAtRef = useRef(0);

  const mapGestureRef = useRef({
    layerStreet: true,
    heroWidth: 390,
    liveZoom: 17,
    streetCenter: null as LatLngPoint | null,
    panX: 0,
    panY: 0,
    scale: 1,
    startPanX: 0,
    startPanY: 0,
    startStreetCenter: null as LatLngPoint | null,
    startScale: 1,
    pinchStartDist: null as number | null,
    pinchStartZoom: 17,
    startPageX: 0,
    startPageY: 0,
    lastTouches: 0,
  });
  mapGestureRef.current.layerStreet = mapLayerStreet;
  mapGestureRef.current.heroWidth = heroMapWidth;
  mapGestureRef.current.liveZoom = liveZoom;
  mapGestureRef.current.streetCenter =
    streetPanCenter ??
    (lastKnownCoords
      ? { lat: lastKnownCoords.lat, lng: lastKnownCoords.lng }
      : (target?.stationLocation ?? null));
  mapGestureRef.current.panX = mapPan.x;
  mapGestureRef.current.panY = mapPan.y;
  mapGestureRef.current.scale = mapScale;

  const indoorPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt) => {
          const touches = evt.nativeEvent.touches;
          const g = mapGestureRef.current;
          g.startPanX = g.panX;
          g.startPanY = g.panY;
          g.startScale = g.scale;
          g.startStreetCenter = g.streetCenter;
          g.pinchStartZoom = g.liveZoom;
          if (touches.length >= 2 && touches[0] && touches[1]) {
            g.pinchStartDist = Math.max(
              14,
              Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY),
            );
            g.lastTouches = 2;
          } else if (touches[0]) {
            g.pinchStartDist = null;
            g.startPageX = touches[0].pageX;
            g.startPageY = touches[0].pageY;
            g.lastTouches = 1;
          }
        },
        onPanResponderMove: (evt) => {
          const touches = evt.nativeEvent.touches;
          const g = mapGestureRef.current;
          if (touches.length >= 2 && touches[0] && touches[1]) {
            const dist = Math.hypot(
              touches[0].pageX - touches[1].pageX,
              touches[0].pageY - touches[1].pageY,
            );
            if (!g.pinchStartDist || g.lastTouches < 2) {
              g.pinchStartDist = Math.max(14, dist);
              g.startScale = g.scale;
              g.pinchStartZoom = g.liveZoom;
              g.lastTouches = 2;
              return;
            }
            if (g.layerStreet) {
              const rawZoom = Math.max(
                12,
                Math.min(18, g.pinchStartZoom + Math.log2(dist / g.pinchStartDist)),
              );
              const nextIntZoom = Math.max(12, Math.min(18, Math.round(rawZoom)));
              setLiveZoom(nextIntZoom);
              setMapScale(Math.max(0.7, Math.min(1.5, Math.pow(2, rawZoom - nextIntZoom))));
            } else {
              const nextScale = Math.max(
                0.85,
                Math.min(2.4, g.startScale * (dist / g.pinchStartDist)),
              );
              setMapScale(nextScale);
            }
            return;
          }
          if (touches.length === 1 && touches[0]) {
            if (g.lastTouches >= 2) {
              g.startPanX = g.panX;
              g.startPanY = g.panY;
              g.startStreetCenter = g.streetCenter;
              g.startPageX = touches[0].pageX;
              g.startPageY = touches[0].pageY;
              g.pinchStartDist = null;
              g.lastTouches = 1;
              return;
            }
            const dx = touches[0].pageX - g.startPageX;
            const dy = touches[0].pageY - g.startPageY;
            if (g.layerStreet && g.startStreetCenter) {
              if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
                setStreetPanCenter(shiftGeoCenterByPixels(g.startStreetCenter, dx, dy, g.liveZoom));
              }
            } else {
              setMapPan({
                x: Math.max(-110, Math.min(110, g.startPanX + dx)),
                y: Math.max(-75, Math.min(75, g.startPanY + dy)),
              });
            }
          }
        },
        onPanResponderRelease: () => {
          mapGestureRef.current.pinchStartDist = null;
          mapGestureRef.current.lastTouches = 0;
          if (mapGestureRef.current.layerStreet) {
            setMapScale(1);
          }
        },
        onPanResponderTerminate: () => {
          mapGestureRef.current.pinchStartDist = null;
          mapGestureRef.current.lastTouches = 0;
          if (mapGestureRef.current.layerStreet) {
            setMapScale(1);
          }
        },
      }),
    [],
  );

  const fromStyle = getLineBadgeStyle(
    target?.fromLineId ?? null,
    target?.fromLineName,
    target?.fromLineColorHex,
  );
  const toStyle = getLineBadgeStyle(
    target?.toLineId ?? null,
    target?.toLineName,
    target?.toLineColorHex,
  );
  const isInterchange = Boolean(target?.toLineId);

  const scheduleQuery = useStationSchedule(
    cityCode,
    visible && target?.stationId ? target.stationId : null,
  );

  const indoorRouteQuery = useQuery<IndoorRouteResponse['data'] | null>({
    queryKey: ['indoor-route', cityCode, target?.stationId ?? 'none', guideMode, requireStepFree],
    enabled: visible && Boolean(target?.stationId),
    staleTime: 10 * 60 * 1000,
    retry: 0,
    queryFn: async () => {
      if (!target?.stationId) return null;
      try {
        const toNode = guideMode === 'cab_pickup' ? 'gate-exit-1' : 'pf-transfer-2';
        const res = await indoorClient.request(
          `/v1/cities/${encodeURIComponent(cityCode)}/stations/${encodeURIComponent(target.stationId)}/indoor-route?fromNodeId=pf-arrival-1&toNodeId=${encodeURIComponent(toNode)}&requireStepFree=${String(requireStepFree || target.stepFree)}`,
          IndoorRouteResponseSchema,
        );
        return res.data;
      } catch {
        return null;
      }
    },
  });

  const plan = useMemo(() => {
    if (!target) return null;
    return buildIndoorShortestPathPlan({
      stationName: target.stationName,
      fromLineLabel: fromStyle.label,
      toLineLabel: toStyle.label,
      isInterchange,
      towards: target.towards,
      walkMinutes: target.walkMinutes,
      stepFree: requireStepFree || target.stepFree,
      gates: target.gates,
      mode: guideMode,
      verifiedRoute: indoorRouteQuery.data ?? null,
    });
  }, [
    target,
    fromStyle.label,
    toStyle.label,
    isInterchange,
    requireStepFree,
    guideMode,
    indoorRouteQuery.data,
  ]);

  // Reset modal state & anchor walking start point on open/target change
  useEffect(() => {
    if (!visible) {
      stopVoiceGuidance();
      return;
    }
    setViewMode('2d');
    setGuideMode('transfer_or_exit');
    setActiveStepIdx(0);
    setAutoVoiceWalk(true);
    setMapLayerStreet(true);
    setMapIs3D(false);
    setStreetPanCenter(null);
    setManualStartUnlocked(false);
    const seed = lastKnownCoords ? { lat: lastKnownCoords.lat, lng: lastKnownCoords.lng } : null;
    const distFromTarget =
      seed &&
      target?.stationLocation &&
      (target.stationLocation.lat !== 0 || target.stationLocation.lng !== 0)
        ? haversineDistanceMeters(seed, target.stationLocation)
        : 0;
    setLiveZoom(distFromTarget > 650 ? 14 : 17);
    setMapPan({ x: 0, y: 0 });
    setMapScale(1);
    setWalkStartCoords(seed);
    setWalkTrail(seed ? [seed] : []);
  }, [visible, target?.stationName, target?.stationId]);

  // High-frequency real GPS tracking while walking (records trail every ~2m to paint walked grey path)
  useEffect(() => {
    if (!visible) return;
    let active = true;
    let watchSub: Location.LocationSubscription | null = null;

    const startGpsTracker = async () => {
      const status = await expoPermissionAdapter.getForegroundLocationStatus();
      if (!active || (status !== 'foreground_only' && status !== 'precise_granted')) return;
      try {
        watchSub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.BestForNavigation,
            timeInterval: 1_500,
            distanceInterval: 2,
          },
          (loc) => {
            if (!active) return;
            const nextPt = { lat: loc.coords.latitude, lng: loc.coords.longitude };
            setGpsAccuracyMeters(
              loc.coords.accuracy !== null ? Math.round(loc.coords.accuracy) : null,
            );
            setLastKnownCoords({
              lat: nextPt.lat,
              lng: nextPt.lng,
              speedMps: loc.coords.speed ?? null,
              updatedAt: Date.now(),
            });
            setWalkStartCoords((prev) => prev ?? nextPt);
            setWalkTrail((prev) => {
              const last = prev[prev.length - 1];
              if (last && haversineDistanceMeters(last, nextPt) < 2) {
                return prev;
              }
              return [...prev.slice(-120), nextPt];
            });
          },
        );
      } catch {
        // Indoor/basement GPS loss is normal inside stations.
      }
    };

    void startGpsTracker();
    return () => {
      active = false;
      watchSub?.remove();
    };
  }, [visible, setLastKnownCoords]);

  useEffect(() => {
    if (!visible || viewMode !== 'ar') return;
    let sub: Location.LocationSubscription | null = null;
    void Location.watchHeadingAsync((h) => {
      const deg = h.trueHeading >= 0 ? h.trueHeading : h.magHeading;
      setHeadingDeg(Math.round(deg));
    })
      .then((s) => {
        sub = s;
      })
      .catch(() => {
        setHeadingDeg(null);
      });

    return () => {
      sub?.remove();
    };
  }, [visible, viewMode]);

  const speakCurrentStep = useCallback(
    (step: FloorplanStep | undefined) => {
      if (!step) return;
      const localized = getStepTextByLocale(step, locale);
      speakGuidance(localized.voice, locale, voiceEnabled);
    },
    [locale, voiceEnabled],
  );

  const currentGeoPoint: LatLngPoint | null = useMemo(
    () => (lastKnownCoords ? { lat: lastKnownCoords.lat, lng: lastKnownCoords.lng } : null),
    [lastKnownCoords],
  );

  const validDestPoint: LatLngPoint | null = useMemo(
    () =>
      target?.stationLocation &&
      (target.stationLocation.lat !== 0 || target.stationLocation.lng !== 0)
        ? target.stationLocation
        : null,
    [target?.stationLocation],
  );

  const metroApproach = useMemo(() => {
    const route = activeJourneyOption ?? selectedRouteOption;
    if (!route || !target) {
      return {
        stopsOnApproach: [] as TrackedRouteStop[],
        stopsLeftCount: 0,
        etaMinToInterchange: 0,
        currentStopName: null as string | null,
      };
    }
    const matched = matchLiveJourneyProgress({
      option: route,
      userCoords: currentGeoPoint,
      manualStationId: userConfirmedStationId,
    });
    const stops = matched.timelineStops;
    const needleName = target.stationName.trim().toLowerCase();
    const targetIdx = stops.findIndex(
      (s) =>
        (target.stationId && s.stationId === target.stationId) ||
        s.name.trim().toLowerCase() === needleName,
    );
    const currentIdx = matched.currentStopIndex ?? 0;
    if (targetIdx > currentIdx) {
      const slice = stops.slice(currentIdx, targetIdx + 1);
      const firstCum = slice[0]?.cumulativeRouteMinutes ?? 0;
      const lastCum = slice[slice.length - 1]?.cumulativeRouteMinutes ?? 0;
      return {
        stopsOnApproach: slice,
        stopsLeftCount: targetIdx - currentIdx,
        etaMinToInterchange: Math.max(1, lastCum - firstCum),
        currentStopName: matched.currentStop?.name ?? slice[0]?.name ?? null,
      };
    }
    return {
      stopsOnApproach: [] as TrackedRouteStop[],
      stopsLeftCount: 0,
      etaMinToInterchange: 0,
      currentStopName: matched.currentStop?.name ?? null,
    };
  }, [activeJourneyOption, selectedRouteOption, target, currentGeoPoint, userConfirmedStationId]);

  const liveDistanceToTargetMeters = useMemo(
    () =>
      currentGeoPoint && validDestPoint
        ? Math.round(haversineDistanceMeters(currentGeoPoint, validDestPoint))
        : null,
    [currentGeoPoint, validDestPoint],
  );

  const notYetAtInterchange =
    !manualStartUnlocked &&
    ((liveDistanceToTargetMeters !== null && liveDistanceToTargetMeters > 180) ||
      metroApproach.stopsLeftCount > 0);

  // Continuous turn-by-turn voice narration once at station (or manually started);
  // while still riding stops before interchange, give one concise stops-left reminder instead.
  useEffect(() => {
    if (!visible || !plan || !voiceEnabled) {
      return;
    }
    if (notYetAtInterchange) {
      if (metroApproach.stopsLeftCount > 0) {
        const approachMsg =
          locale === 'hi'
            ? `${target?.stationName ?? 'इंटरचेंज'} पहुंचने में अभी ${metroApproach.stopsLeftCount} स्टॉप बाकी हैं। ट्रेन में बैठे रहें, पहुंचने पर प्लेटफॉर्म बदलने का रास्ता शुरू होगा।`
            : `${metroApproach.stopsLeftCount} ${metroApproach.stopsLeftCount === 1 ? 'stop' : 'stops'} left before ${target?.stationName ?? 'interchange'}. Stay seated until arrival.`;
        speakGuidance(approachMsg, locale, true);
      }
      return;
    }
    const current = plan.steps[activeStepIdx];
    if (!current) return;

    const localized = getStepTextByLocale(current, locale);
    let advanceTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleNextStep = () => {
      if (!autoVoiceWalk || activeStepIdx >= plan.steps.length - 1) return;
      if (advanceTimer) clearTimeout(advanceTimer);
      advanceTimer = setTimeout(() => {
        setActiveStepIdx((prev) => (prev < plan.steps.length - 1 ? prev + 1 : prev));
      }, 2800);
    };

    const spoke = speakGuidance(localized.voice, locale, true, {
      onDone: scheduleNextStep,
      onError: scheduleNextStep,
    });

    const fallbackTimer =
      autoVoiceWalk && activeStepIdx < plan.steps.length - 1
        ? setTimeout(
            () => {
              setActiveStepIdx((prev) => (prev < plan.steps.length - 1 ? prev + 1 : prev));
            },
            spoke ? 9500 : 6500,
          )
        : null;

    return () => {
      if (advanceTimer) clearTimeout(advanceTimer);
      if (fallbackTimer) clearTimeout(fallbackTimer);
    };
  }, [
    visible,
    plan,
    activeStepIdx,
    voiceEnabled,
    autoVoiceWalk,
    locale,
    notYetAtInterchange,
    metroApproach.stopsLeftCount,
    target?.stationName,
  ]);

  const refreshManualGpsLock = useCallback(async () => {
    const status = await expoPermissionAdapter.getForegroundLocationStatus();
    if (status !== 'foreground_only' && status !== 'precise_granted') return;
    const pos = await expoPermissionAdapter.getCurrentCoords();
    if (pos) {
      const nextPt = { lat: pos.lat, lng: pos.lng };
      setLastKnownCoords({ lat: pos.lat, lng: pos.lng, speedMps: null, updatedAt: Date.now() });
      setWalkStartCoords((prev) => prev ?? nextPt);
      setWalkTrail((prev) => (prev.length === 0 ? [nextPt] : prev));
    }
  }, [setLastKnownCoords]);

  const walkTracking = useMemo(
    () =>
      computeLiveWalkTracking({
        startCoords: walkStartCoords,
        currentCoords: currentGeoPoint,
        destinationCoords: validDestPoint,
        trailPoints: walkTrail,
        nominalPlanMeters: plan?.totalDistanceMeters ?? 75,
      }),
    [walkStartCoords, currentGeoPoint, validDestPoint, walkTrail, plan?.totalDistanceMeters],
  );

  // Spoken alert (throttled to every 15s) when user walks off-route or wrong direction
  useEffect(() => {
    if (!visible || !voiceEnabled || walkTracking.status !== 'off_route') return;
    const now = Date.now();
    if (now - lastOffRouteVoiceAtRef.current < 15_000) return;
    lastOffRouteVoiceAtRef.current = now;
    const msg =
      locale === 'hi'
        ? `चेतावनी: आप सही रास्ते से ${walkTracking.crossTrackDeviationMeters} मीटर भटक गए हैं। नीली लाइन की तरफ वापस मुड़ें।`
        : `Off route warning: you are ${walkTracking.crossTrackDeviationMeters} meters off path. Turn back toward the blue route.`;
    speakGuidance(msg, locale, true);
  }, [visible, voiceEnabled, walkTracking.status, walkTracking.crossTrackDeviationMeters, locale]);

  if (!target || !plan) return null;

  const activeColor = isInterchange ? toStyle.stripe : fromStyle.stripe;
  const currentStep = plan.steps[Math.min(activeStepIdx, plan.steps.length - 1)] ?? plan.steps[0];
  const currentLocalized = currentStep
    ? getStepTextByLocale(currentStep, locale)
    : { headline: '', voice: '' };
  const splitCorridor = splitPolylineByProgress(plan.nodes, walkTracking.progressFraction);
  const coveredCorridorPoints = splitCorridor.coveredPoints.map((n) => `${n.x},${n.y}`).join(' ');
  const remainingCorridorPoints = splitCorridor.remainingPoints
    .map((n) => `${n.x},${n.y}`)
    .join(' ');

  const arrivalPlatformMeta =
    scheduleQuery.data?.platforms.find((p) => p.lineId === target.fromLineId) ??
    scheduleQuery.data?.platforms[0];
  const targetTowardsNeedle = (target.towards ?? '').toLowerCase();
  const targetPlatformMeta =
    scheduleQuery.data?.platforms.find(
      (p) =>
        p.lineId === (target.toLineId ?? target.fromLineId) &&
        targetTowardsNeedle.length > 0 &&
        p.towards.toLowerCase().includes(targetTowardsNeedle.slice(0, 6)),
    ) ??
    scheduleQuery.data?.platforms.find(
      (p) => p.lineId === (target.toLineId ?? target.fromLineId),
    ) ??
    scheduleQuery.data?.platforms[1] ??
    arrivalPlatformMeta;

  const fromPlatformText =
    target.fromPlatformLabel ?? arrivalPlatformMeta?.platformLabel ?? 'PF 1 (Est.)';
  const rawToPlatformText = isInterchange
    ? (target.toPlatformLabel ?? targetPlatformMeta?.platformLabel ?? 'PF 2 (Est.)')
    : 'Exit Gate';
  const toPlatformText =
    isInterchange && rawToPlatformText === fromPlatformText
      ? fromPlatformText === 'PF 1 (Est.)'
        ? 'PF 2 (Est.)'
        : 'PF 1 (Est.)'
      : rawToPlatformText;
  const nextBoardInMin = targetPlatformMeta?.upcomingMinutes[0] ?? null;

  const scaleStepMeter = Math.max(15, Math.round(walkTracking.totalRouteMeters / 3));
  const startNodePt = plan.nodes[0] ?? { x: 46, y: 42 };
  const endNodePt = plan.nodes[plan.nodes.length - 1] ?? { x: 266, y: 150 };
  const liftNodePt = plan.nodes[1] ?? { x: 145, y: 86 };
  const stairsNodePt = plan.nodes[2] ?? { x: 215, y: 120 };

  const liveStationDistanceMeters = liveDistanceToTargetMeters;

  const approachStopGeo = metroApproach.stopsOnApproach
    .filter((s) => s.location.lat !== 0 || s.location.lng !== 0)
    .map((s) => s.location);

  const streetPointsInput: (LatLngPoint | null)[] = [
    walkStartCoords ?? currentGeoPoint,
    currentGeoPoint,
    validDestPoint,
    ...approachStopGeo,
    ...walkTrail,
  ];
  const mapCenter = streetPanCenter ?? currentGeoPoint ?? validDestPoint ?? null;
  const interchangeSlippy = computeSlippyMapLayout({
    points: streetPointsInput,
    width: heroMapWidth,
    height: 256,
    dark: isDark,
    centerOverride: mapCenter,
    fixedZoom: liveZoom,
  });
  const streetStartPt = interchangeSlippy.points[0] ?? null;
  const streetYouPt = interchangeSlippy.points[1] ?? null;
  const streetDestPt = interchangeSlippy.points[2] ?? null;
  const approachStopCount = approachStopGeo.length;
  const streetApproachStopPts = interchangeSlippy.points
    .slice(3, 3 + approachStopCount)
    .map((pt, idx) => ({
      stop: metroApproach.stopsOnApproach[idx],
      point: pt,
    }))
    .filter(
      (
        entry,
      ): entry is {
        readonly stop: TrackedRouteStop;
        readonly point: { readonly x: number; readonly y: number };
      } => Boolean(entry.stop && entry.point),
    );
  const streetTrailPts = interchangeSlippy.points
    .slice(3 + approachStopCount)
    .filter((pt): pt is { readonly x: number; readonly y: number } => pt !== null);
  const walkedGeoPolyline =
    streetStartPt && streetYouPt
      ? [streetStartPt, ...streetTrailPts, streetYouPt].map((p) => `${p.x},${p.y}`).join(' ')
      : '';
  const approachGeoPolyline =
    streetApproachStopPts.length >= 2
      ? streetApproachStopPts.map((p) => `${p.point.x},${p.point.y}`).join(' ')
      : streetYouPt && streetDestPt
        ? `${streetYouPt.x},${streetYouPt.y} ${streetDestPt.x},${streetDestPt.y}`
        : '';

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView
        style={[styles.safe, { backgroundColor: isDark ? colors.background : '#F8FAFC' }]}
        edges={['top', 'bottom']}
      >
        {/* TOP NAVIGATION HEADER */}
        <View style={styles.topBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={onClose}
            style={[
              styles.iconBtn,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
          </Pressable>

          <View style={styles.topTitleWrap}>
            <Text style={[styles.topTitle, { color: colors.textPrimary }]} numberOfLines={1}>
              {target.stationName}
            </Text>
            <Text style={[styles.topKicker, { color: colors.textSecondary }]}>
              {isInterchange ? 'Shortest Interchange Path' : 'Shortest Exit & Cab Path'}
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={voiceEnabled ? 'Mute voice guide' : 'Unmute voice guide'}
            onPress={() => {
              if (voiceEnabled) stopVoiceGuidance();
              onToggleVoice();
            }}
            style={[
              styles.voiceBtn,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            <Ionicons
              name={voiceEnabled ? 'volume-high' : 'volume-mute'}
              size={19}
              color={colors.textPrimary}
            />
          </Pressable>
        </View>

        {/* SEGMENTED MODE SWITCHER: PLATFORM TRANSFER VS CAB & AUTO LANE */}
        <View
          style={[
            styles.modeSwitchRow,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setGuideMode('transfer_or_exit');
              setActiveStepIdx(0);
            }}
            style={[
              styles.modeTab,
              guideMode === 'transfer_or_exit'
                ? { backgroundColor: isDark ? '#334155' : '#0F172A' }
                : undefined,
            ]}
          >
            <Ionicons
              name={isInterchange ? 'swap-horizontal' : 'exit-outline'}
              size={15}
              color={guideMode === 'transfer_or_exit' ? '#FFFFFF' : colors.textPrimary}
            />
            <Text
              style={[
                styles.modeTabText,
                { color: guideMode === 'transfer_or_exit' ? '#FFFFFF' : colors.textPrimary },
              ]}
            >
              {isInterchange ? 'Platform Transfer' : 'Exit Gate'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setGuideMode('cab_pickup');
              setActiveStepIdx(0);
            }}
            style={[
              styles.modeTab,
              guideMode === 'cab_pickup'
                ? { backgroundColor: isDark ? '#334155' : '#0F172A' }
                : undefined,
            ]}
          >
            <Ionicons
              name="car-sport-outline"
              size={15}
              color={guideMode === 'cab_pickup' ? '#FFFFFF' : colors.textPrimary}
            />
            <Text
              style={[
                styles.modeTabText,
                { color: guideMode === 'cab_pickup' ? '#FFFFFF' : colors.textPrimary },
              ]}
            >
              Cab & Auto Lane
            </Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
          {/* FULL-WIDTH INTERACTIVE ARCHITECTURAL 3D INDOOR / STREET MAP HERO OR LIVE CAMERA AR */}
          {viewMode === '2d' ? (
            <View
              style={[styles.heroMapContainer, { backgroundColor: isDark ? '#18181B' : '#E2E8F0' }]}
              onLayout={(e) => {
                const w = Math.round(e.nativeEvent.layout.width);
                if (w > 120 && Math.abs(w - heroMapWidth) > 2) {
                  setHeroMapWidth(w);
                }
              }}
            >
              <View
                {...indoorPanResponder.panHandlers}
                style={[
                  styles.heroMapCanvas,
                  {
                    transform: [
                      { translateX: mapLayerStreet ? 0 : mapPan.x },
                      { translateY: mapLayerStreet ? 0 : mapPan.y },
                      { scale: mapScale },
                      ...(mapIs3D && !mapLayerStreet
                        ? [{ perspective: 900 }, { rotateX: '10deg' }]
                        : []),
                    ],
                  },
                ]}
              >
                {mapLayerStreet ? (
                  <>
                    {interchangeSlippy.tiles.map((tile) => (
                      <Image
                        key={tile.key}
                        source={{ uri: tile.url }}
                        style={{
                          position: 'absolute',
                          left: tile.left,
                          top: tile.top,
                          width: 256,
                          height: 256,
                        }}
                        resizeMode="cover"
                      />
                    ))}

                    {/* REAL GPS + METRO APPROACH TRACK: GREY WALKED TRAIL + LINE/BLUE REST PATH */}
                    <Svg
                      width={heroMapWidth}
                      height={256}
                      viewBox={`0 0 ${heroMapWidth} 256`}
                      style={StyleSheet.absoluteFill}
                      pointerEvents="none"
                    >
                      {approachGeoPolyline ? (
                        <>
                          <Polyline
                            points={approachGeoPolyline}
                            fill="none"
                            stroke="#FFFFFF"
                            strokeWidth="10"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <Polyline
                            points={approachGeoPolyline}
                            fill="none"
                            stroke={
                              walkTracking.status === 'off_route'
                                ? '#EF4444'
                                : streetApproachStopPts.length >= 2
                                  ? fromStyle.stripe
                                  : '#2563EB'
                            }
                            strokeWidth="6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </>
                      ) : null}

                      {streetApproachStopPts.map(({ stop, point }, idx) => {
                        const isLast = idx === streetApproachStopPts.length - 1;
                        return (
                          <G key={stop.key}>
                            <Circle
                              cx={point.x}
                              cy={point.y}
                              r={isLast ? '7.5' : '5.5'}
                              fill={idx === 0 ? '#64748B' : isLast ? activeColor : '#FFFFFF'}
                              stroke={isLast ? '#FFFFFF' : fromStyle.stripe}
                              strokeWidth="2.5"
                            />
                            <Rect
                              x={Math.max(6, Math.min(heroMapWidth - 96, point.x - 45))}
                              y={point.y < 36 ? point.y + 10 : point.y - 24}
                              width="90"
                              height="15"
                              rx="7"
                              fill="rgba(15,23,42,0.86)"
                            />
                            <SvgText
                              x={Math.max(51, Math.min(heroMapWidth - 51, point.x))}
                              y={point.y < 36 ? point.y + 20.5 : point.y - 13.5}
                              fontSize="8"
                              fontWeight="800"
                              fill="#FFFFFF"
                              textAnchor="middle"
                            >
                              {stop.name.slice(0, 15)}
                            </SvgText>
                          </G>
                        );
                      })}

                      {walkedGeoPolyline ? (
                        <>
                          <Polyline
                            points={walkedGeoPolyline}
                            fill="none"
                            stroke="#FFFFFF"
                            strokeWidth="10"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <Polyline
                            points={walkedGeoPolyline}
                            fill="none"
                            stroke="#94A3B8"
                            strokeWidth="6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </>
                      ) : null}

                      {streetStartPt ? (
                        <Circle
                          cx={streetStartPt.x}
                          cy={streetStartPt.y}
                          r="6.5"
                          fill="#64748B"
                          stroke="#FFFFFF"
                          strokeWidth="2.5"
                        />
                      ) : null}

                      {streetDestPt ? (
                        <>
                          <Circle
                            cx={streetDestPt.x}
                            cy={streetDestPt.y}
                            r="12"
                            fill="#2563EB"
                            fillOpacity={0.22}
                          />
                          <Circle
                            cx={streetDestPt.x}
                            cy={streetDestPt.y}
                            r="7"
                            fill="#FFFFFF"
                            stroke="#2563EB"
                            strokeWidth="3.2"
                          />
                        </>
                      ) : null}

                      {streetYouPt ? (
                        <>
                          <Circle
                            cx={streetYouPt.x}
                            cy={streetYouPt.y}
                            r="18"
                            fill={walkTracking.status === 'off_route' ? '#EF4444' : '#2563EB'}
                            fillOpacity={0.24}
                          />
                          <Circle
                            cx={streetYouPt.x}
                            cy={streetYouPt.y}
                            r="8"
                            fill={walkTracking.status === 'off_route' ? '#DC2626' : '#2563EB'}
                            stroke="#FFFFFF"
                            strokeWidth="3"
                          />
                        </>
                      ) : null}
                    </Svg>
                  </>
                ) : (
                  <Svg
                    width="100%"
                    height="100%"
                    viewBox="0 0 320 205"
                    style={StyleSheet.absoluteFill}
                    pointerEvents="none"
                  >
                    {/* 3D Architectural Concourse Floor & Colored Platform Track Zones */}
                    <Rect
                      x="0"
                      y="0"
                      width="320"
                      height="205"
                      fill={isDark ? '#1E293B' : '#EAECEF'}
                    />
                    <Polygon
                      points="0,0 78,0 44,205 0,205"
                      fill={fromStyle.stripe}
                      fillOpacity={isDark ? 0.25 : 0.2}
                    />
                    <Line
                      x1="28"
                      y1="0"
                      x2="6"
                      y2="205"
                      stroke="#FFFFFF"
                      strokeOpacity={0.65}
                      strokeWidth="3"
                    />
                    <Polygon
                      points="262,0 320,0 320,205 224,205"
                      fill={activeColor}
                      fillOpacity={isDark ? 0.28 : 0.22}
                    />
                    <Line
                      x1="286"
                      y1="0"
                      x2="256"
                      y2="205"
                      stroke="#FFFFFF"
                      strokeOpacity={0.65}
                      strokeWidth="3"
                    />
                    <Polygon
                      points="66,22 252,22 240,168 54,168"
                      fill={isDark ? '#273549' : '#F8FAFC'}
                      stroke={isDark ? '#475569' : '#CBD5E1'}
                      strokeWidth="2"
                    />
                    <Rect
                      x="95"
                      y="64"
                      width="58"
                      height="42"
                      rx="4"
                      fill={isDark ? '#1E293B' : '#E2E8F0'}
                    />
                    <Rect
                      x="170"
                      y="82"
                      width="52"
                      height="38"
                      rx="4"
                      fill={isDark ? '#1E293B' : '#E2E8F0'}
                    />

                    {/* Alternate longer corridor hint */}
                    {plan.decoyEdges.map((edge, idx) => (
                      <Line
                        key={`decoy-${idx}`}
                        x1={edge.x1}
                        y1={edge.y1}
                        x2={edge.x2}
                        y2={edge.y2}
                        stroke={isDark ? 'rgba(148,163,184,0.35)' : 'rgba(100,116,139,0.28)'}
                        strokeWidth="3"
                        strokeDasharray="5,5"
                      />
                    ))}

                    {/* Remaining Rest Corridor in Royal Blue + Walked Covered Corridor in Grey */}
                    {remainingCorridorPoints ? (
                      <>
                        <Polyline
                          points={remainingCorridorPoints}
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="12"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <Polyline
                          points={remainingCorridorPoints}
                          fill="none"
                          stroke="#2563EB"
                          strokeWidth="6.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </>
                    ) : null}

                    {coveredCorridorPoints ? (
                      <>
                        <Polyline
                          points={coveredCorridorPoints}
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="12"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <Polyline
                          points={coveredCorridorPoints}
                          fill="none"
                          stroke="#94A3B8"
                          strokeWidth="6.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </>
                    ) : null}

                    {plan.nodes.slice(0, -1).map((node, idx) => {
                      const nextNode = plan.nodes[idx + 1];
                      if (!nextNode) return null;
                      const mx = Math.round((node.x + nextNode.x) / 2);
                      const my = Math.round((node.y + nextNode.y) / 2);
                      return (
                        <SvgText
                          key={`chev-${node.id}`}
                          x={mx}
                          y={my + 3}
                          fontSize="9.5"
                          fontWeight="900"
                          fill="#FFFFFF"
                          textAnchor="middle"
                        >
                          »
                        </SvgText>
                      );
                    })}

                    <G>
                      <Rect
                        x={liftNodePt.x - 10}
                        y={liftNodePt.y + 12}
                        width="20"
                        height="20"
                        rx="5"
                        fill="#334155"
                        stroke="#FFFFFF"
                        strokeWidth="1.4"
                      />
                      <SvgText
                        x={liftNodePt.x}
                        y={liftNodePt.y + 25}
                        fontSize="8.5"
                        fontWeight="800"
                        fill="#FFFFFF"
                        textAnchor="middle"
                      >
                        ⇅
                      </SvgText>
                    </G>
                    <G>
                      <Rect
                        x={stairsNodePt.x - 10}
                        y={stairsNodePt.y + 10}
                        width="20"
                        height="20"
                        rx="5"
                        fill="#334155"
                        stroke="#FFFFFF"
                        strokeWidth="1.4"
                      />
                      <SvgText
                        x={stairsNodePt.x}
                        y={stairsNodePt.y + 23.5}
                        fontSize="8"
                        fontWeight="800"
                        fill="#FFFFFF"
                        textAnchor="middle"
                      >
                        Steps
                      </SvgText>
                    </G>

                    <Circle
                      cx={startNodePt.x}
                      cy={startNodePt.y}
                      r="6.5"
                      fill="#94A3B8"
                      stroke="#FFFFFF"
                      strokeWidth="2.5"
                    />
                    {splitCorridor.currentPoint ? (
                      <Circle
                        cx={splitCorridor.currentPoint.x}
                        cy={splitCorridor.currentPoint.y}
                        r="8.5"
                        fill={walkTracking.status === 'off_route' ? '#EF4444' : '#2563EB'}
                        stroke="#FFFFFF"
                        strokeWidth="2.5"
                      />
                    ) : null}
                    <Circle
                      cx={endNodePt.x}
                      cy={endNodePt.y}
                      r="6.5"
                      fill="#FFFFFF"
                      stroke="#2563EB"
                      strokeWidth="3.2"
                    />
                  </Svg>
                )}

                {/* FLOATING LIVE WALK HUD + CALLOUT BADGES SAFELY INSET */}
                <View style={styles.startCalloutWrap} pointerEvents="none">
                  <View
                    style={[
                      styles.startBadgeDark,
                      {
                        backgroundColor:
                          walkTracking.status === 'off_route'
                            ? '#DC2626'
                            : walkTracking.status === 'arrived'
                              ? '#16A34A'
                              : '#0F172A',
                      },
                    ]}
                  >
                    <Text style={styles.startBadgeText}>
                      {walkTracking.status === 'off_route'
                        ? 'Off Route'
                        : walkTracking.status === 'arrived'
                          ? 'Arrived'
                          : 'Start'}
                    </Text>
                  </View>
                  <View style={styles.startPfPill}>
                    <Text style={styles.startPfText}>
                      {metroApproach.stopsLeftCount > 0
                        ? `${metroApproach.stopsLeftCount} ${metroApproach.stopsLeftCount === 1 ? 'stop' : 'stops'} left · ~${metroApproach.etaMinToInterchange} min`
                        : `${walkTracking.coveredMeters} m walked · ${walkTracking.remainingMeters} m rest`}
                    </Text>
                  </View>
                </View>

                <View style={styles.toCalloutCard} pointerEvents="none">
                  <Text style={styles.toCalloutKicker}>To</Text>
                  <Text style={styles.toCalloutPf}>{toPlatformText}</Text>
                  <View
                    style={[
                      styles.toLinePill,
                      { backgroundColor: isInterchange ? toStyle.stripe : '#2563EB' },
                    ]}
                  >
                    <Text style={styles.toLineText}>
                      {isInterchange ? toStyle.label : 'Exit & Cabs'}
                    </Text>
                  </View>
                </View>
              </View>

              {/* RIGHT FLOATING MAP TOOLS STACK: STREET MAP LAYER, 3D/2D, RE-CENTER */}
              <View style={styles.mapToolsStack}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Toggle live street map layer"
                  onPress={() => setMapLayerStreet((v) => !v)}
                  style={[
                    styles.mapToolBtn,
                    mapLayerStreet ? { backgroundColor: '#EFF6FF' } : undefined,
                  ]}
                >
                  <Ionicons
                    name="layers-outline"
                    size={16}
                    color={mapLayerStreet ? '#2563EB' : '#0F172A'}
                  />
                </Pressable>
                <View style={styles.mapToolDivider} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Toggle 3D indoor view"
                  onPress={() => {
                    setMapLayerStreet(false);
                    setMapIs3D((v) => !v);
                  }}
                  style={[
                    styles.mapToolBtn,
                    mapIs3D && !mapLayerStreet ? { backgroundColor: '#EFF6FF' } : undefined,
                  ]}
                >
                  <Text
                    style={[
                      styles.mapTool3DText,
                      { color: mapIs3D && !mapLayerStreet ? '#2563EB' : '#0F172A' },
                    ]}
                  >
                    {mapIs3D ? '3D' : '2D'}
                  </Text>
                </Pressable>
                <View style={styles.mapToolDivider} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Overview or re-center route"
                  onPress={() => {
                    setStreetPanCenter(null);
                    setLiveZoom((z) => (z >= 17 ? 14 : 17));
                    setMapPan({ x: 0, y: 0 });
                    setMapScale(1);
                  }}
                  style={styles.mapToolBtn}
                >
                  <Ionicons name="navigate-outline" size={16} color="#0F172A" />
                </Pressable>
              </View>

              {/* BOTTOM-LEFT GPS TARGET + DISTANCE SCALE BAR */}
              <View style={styles.mapBottomLeftDock} pointerEvents="box-none">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Center on my current GPS"
                  onPress={() => {
                    setStreetPanCenter(null);
                    setLiveZoom(17);
                    setMapPan({ x: 0, y: 0 });
                    setMapScale(1);
                    void refreshManualGpsLock();
                  }}
                  style={styles.mapLocateCircle}
                >
                  <Ionicons name="locate" size={17} color="#0F172A" />
                </Pressable>

                <View style={styles.scaleBarWrap} pointerEvents="none">
                  <View style={styles.scaleLabelsRow}>
                    <Text style={styles.scaleText}>0</Text>
                    <Text style={styles.scaleText}>{scaleStepMeter}</Text>
                    <Text style={styles.scaleText}>{scaleStepMeter * 2}</Text>
                    <Text style={styles.scaleText}>{walkTracking.totalRouteMeters} m</Text>
                  </View>
                  <View style={styles.scaleLine}>
                    <View style={styles.scaleTick} />
                    <View style={styles.scaleTick} />
                    <View style={styles.scaleTick} />
                    <View style={styles.scaleTick} />
                  </View>
                </View>
              </View>
            </View>
          ) : (
            <View style={styles.arViewportWrap}>
              <View style={styles.arViewport}>
                {cameraPermission?.granted ? (
                  <CameraView style={StyleSheet.absoluteFill} facing="back" />
                ) : (
                  <View style={styles.arPermissionFallback}>
                    <Ionicons name="camera-outline" size={34} color="#93C5FD" />
                    <Text style={styles.arFallbackTitle}>Camera permission enables AR view</Text>
                    <Text style={styles.arFallbackBody}>
                      See colored turn arrows & meter distances overlaid live over the station
                      walkway.
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void requestCameraPermission()}
                      style={styles.enableCamBtn}
                    >
                      <Text style={styles.enableCamText}>Enable Camera for AR</Text>
                    </Pressable>
                  </View>
                )}

                <View style={styles.arHudOverlay} pointerEvents="box-none">
                  <View style={styles.arTopPills}>
                    <View style={styles.hudChip}>
                      <Ionicons name="compass" size={14} color="#60A5FA" />
                      <Text style={styles.hudChipText}>
                        {toPlatformText} · {headingDeg !== null ? `${headingDeg}°` : 'AR Compass'}
                      </Text>
                    </View>

                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setViewMode('2d')}
                      style={styles.arExitCornerBtn}
                    >
                      <Ionicons name="map-outline" size={14} color="#FFFFFF" />
                      <Text style={styles.arCornerBtnText}>Indoor Map</Text>
                    </Pressable>
                  </View>

                  <View style={[styles.arDirectionChevronCard, { borderColor: activeColor }]}>
                    <View style={[styles.arArrowCircle, { backgroundColor: activeColor }]}>
                      <Ionicons
                        name={getTurnIcon(currentStep?.turnType ?? 'straight')}
                        size={28}
                        color="#FFFFFF"
                      />
                    </View>
                    <View style={styles.arDirBody}>
                      <Text style={styles.arDirHeadline}>
                        {currentStep?.distanceMeters ?? 20}m · {currentLocalized.headline}
                      </Text>
                      <Text style={styles.arDirSub}>{currentLocalized.voice}</Text>
                    </View>
                  </View>

                  <Text style={styles.arSafetyNote}>
                    Live AR HUD · Voice guides every turn automatically (
                    {plan.sourceKind === 'verified_indoor_graph' ? 'Verified' : 'Estimated'})
                  </Text>
                </View>
              </View>
            </View>
          )}

          {/* OVERLAPPING CLEAN FLOATING BOTTOM SHEET */}
          <View
            style={[
              styles.bottomSheetSurface,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.sheetGrabber} />

            {/* LINE TRANSFER TAGS & DISTANCE / DURATION */}
            <View style={styles.transferStrip}>
              <View style={[styles.lineTag, { backgroundColor: fromStyle.stripe }]}>
                <Text style={styles.lineTagText}>{fromStyle.label}</Text>
              </View>
              {isInterchange ? (
                <>
                  <Ionicons name="arrow-forward" size={15} color={colors.textPrimary} />
                  <View style={[styles.lineTag, { backgroundColor: toStyle.stripe }]}>
                    <Text style={styles.lineTagText}>{toStyle.label}</Text>
                  </View>
                </>
              ) : null}
              <View style={styles.stripSpacer} />
              <View style={[styles.metaPill, { backgroundColor: colors.chipSurface }]}>
                <Text style={[styles.metaPillText, { color: colors.textPrimary }]}>
                  ~{plan.totalDistanceMeters} m · {plan.estimatedMinutes} min
                </Text>
              </View>
            </View>

            {/* SIDE-BY-SIDE FROM / BOARD PLATFORM CARDS */}
            <View style={styles.platformRow}>
              <View
                style={[
                  styles.pfCard,
                  { backgroundColor: colors.chipSurface, borderColor: colors.border },
                ]}
              >
                <Ionicons name="train-outline" size={17} color={colors.textPrimary} />
                <View style={styles.pfCardTextCol}>
                  <Text style={[styles.pfCardLabel, { color: colors.textSecondary }]}>From</Text>
                  <Text style={[styles.pfCardValue, { color: colors.textPrimary }]}>
                    {fromPlatformText}
                  </Text>
                </View>
              </View>

              <Ionicons name="walk" size={16} color={colors.textPrimary} />

              <View
                style={[
                  styles.pfCard,
                  { backgroundColor: colors.chipSurface, borderColor: colors.border },
                ]}
              >
                <Ionicons name="train-outline" size={17} color={colors.textPrimary} />
                <View style={styles.pfCardTextCol}>
                  <Text style={[styles.pfCardLabel, { color: colors.textSecondary }]}>
                    Board Platform
                  </Text>
                  <Text style={[styles.pfCardValue, { color: colors.textPrimary }]}>
                    {toPlatformText}
                    {nextBoardInMin !== null ? ` · ~${nextBoardInMin}m` : ''}
                  </Text>
                </View>
              </View>
            </View>

            {/* METRO STOPS REMAINING CARD WHEN USER HAS NOT YET REACHED THIS INTERCHANGE */}
            {metroApproach.stopsLeftCount > 0 ? (
              <View
                style={[
                  styles.approachStopsCard,
                  {
                    backgroundColor: colors.chipSurface,
                    borderColor: fromStyle.stripe,
                  },
                ]}
              >
                <View style={styles.approachHeaderRow}>
                  <View style={[styles.approachBadge, { backgroundColor: fromStyle.stripe }]}>
                    <Text style={styles.approachBadgeText}>
                      {metroApproach.stopsLeftCount}{' '}
                      {metroApproach.stopsLeftCount === 1 ? 'Stop Left' : 'Stops Left'}
                    </Text>
                  </View>
                  <Text style={[styles.approachTitle, { color: colors.textPrimary }]}>
                    Stay on {fromStyle.label} to {target.stationName}
                  </Text>
                  <Text style={[styles.approachEta, { color: colors.textSecondary }]}>
                    ~{metroApproach.etaMinToInterchange} min
                  </Text>
                </View>

                <View style={styles.approachStopsList}>
                  {metroApproach.stopsOnApproach.map((s, idx) => {
                    const isFirst = idx === 0;
                    const isLast = idx === metroApproach.stopsOnApproach.length - 1;
                    return (
                      <View key={s.key} style={styles.approachStopChipRow}>
                        <View
                          style={[
                            styles.approachStopDot,
                            {
                              backgroundColor: isFirst
                                ? '#2563EB'
                                : isLast
                                  ? activeColor
                                  : fromStyle.stripe,
                            },
                          ]}
                        />
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.approachStopName,
                            {
                              color: isFirst || isLast ? colors.textPrimary : colors.textSecondary,
                              fontWeight: isFirst || isLast ? '800' : '600',
                            },
                          ]}
                        >
                          {s.name}
                          {isFirst
                            ? ' (You now)'
                            : isLast
                              ? ` → Change to ${toStyle.label} (${toPlatformText})`
                              : ''}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {/* LIVE COVERED (GREY) VS REST (BLUE) + RIGHT DIRECTION TRACKER */}
            <View
              style={[
                styles.walkTrackerCard,
                {
                  backgroundColor:
                    walkTracking.status === 'off_route'
                      ? isDark
                        ? '#450A0A'
                        : '#FEF2F2'
                      : colors.chipSurface,
                  borderColor:
                    walkTracking.status === 'off_route'
                      ? '#EF4444'
                      : walkTracking.status === 'arrived'
                        ? '#16A34A'
                        : colors.border,
                },
              ]}
            >
              <View style={styles.walkTrackerTopRow}>
                <View style={styles.walkDirectionLeft}>
                  <View
                    style={[
                      styles.walkStatusDot,
                      {
                        backgroundColor:
                          walkTracking.status === 'off_route'
                            ? '#EF4444'
                            : walkTracking.status === 'drifting'
                              ? '#F59E0B'
                              : '#16A34A',
                      },
                    ]}
                  />
                  <Text style={[styles.walkStatusTitle, { color: colors.textPrimary }]}>
                    {walkTracking.statusLabel}
                  </Text>
                </View>
                {walkTracking.targetBearingDeg !== null ? (
                  <Text style={[styles.walkBearingText, { color: colors.textSecondary }]}>
                    {walkTracking.targetBearingDeg}°
                  </Text>
                ) : null}
              </View>

              {/* Split grey covered vs blue remaining bar */}
              <View style={styles.splitProgressTrack}>
                <View
                  style={[
                    styles.splitProgressGrey,
                    { flex: Math.max(0.02, walkTracking.progressFraction) },
                  ]}
                />
                <View
                  style={[
                    styles.splitProgressBlue,
                    { flex: Math.max(0.02, 1 - walkTracking.progressFraction) },
                  ]}
                />
              </View>

              <View style={styles.walkMetricsRow}>
                <Text style={[styles.walkMetricGrey, { color: colors.textSecondary }]}>
                  ● Covered {walkTracking.coveredMeters} m (Grey)
                </Text>
                <Text style={styles.walkMetricBlue}>
                  ● Rest {walkTracking.remainingMeters} m (Blue)
                </Text>
              </View>
            </View>

            {/* LIVE GPS STATUS PILL */}
            <Pressable
              accessibilityRole="button"
              onPress={() => void refreshManualGpsLock()}
              style={[
                styles.gpsBarPill,
                { backgroundColor: colors.chipSurface, borderColor: colors.border },
              ]}
            >
              <View style={styles.gpsPulseDot} />
              <Text numberOfLines={1} style={[styles.gpsStatusText, { color: colors.textPrimary }]}>
                {lastKnownCoords
                  ? `GPS ${lastKnownCoords.lat.toFixed(4)}, ${lastKnownCoords.lng.toFixed(4)}${
                      liveStationDistanceMeters !== null
                        ? ` · ${formatDistanceCompact(liveStationDistanceMeters)} from station`
                        : ''
                    }${gpsAccuracyMeters !== null ? ` (±${gpsAccuracyMeters}m)` : ''}`
                  : 'Tap to lock GPS inside station concourse'}
              </Text>
              <Ionicons name="chevron-forward" size={15} color={colors.textSecondary} />
            </Pressable>

            {/* NUMBERED ROUTE STEPS TIMELINE */}
            <View style={styles.stepsSection}>
              <View style={styles.stepsHeaderRow}>
                <Text style={[styles.stepsSectionTitle, { color: colors.textPrimary }]}>
                  Route Steps{' '}
                  <Text style={[styles.stepsSectionSub, { color: colors.textSecondary }]}>
                    {notYetAtInterchange
                      ? `(Preview at ${target.stationName})`
                      : '(Inside Station · Live)'}
                  </Text>
                </Text>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => setAutoVoiceWalk((v) => !v)}
                  style={[
                    styles.autoMiniPill,
                    {
                      backgroundColor: autoVoiceWalk ? '#ECFDF5' : colors.chipSurface,
                      borderColor: autoVoiceWalk ? '#86EFAC' : colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={autoVoiceWalk ? 'play-circle' : 'pause-circle'}
                    size={13}
                    color={autoVoiceWalk ? '#16A34A' : colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.autoMiniText,
                      { color: autoVoiceWalk ? '#15803D' : colors.textSecondary },
                    ]}
                  >
                    {autoVoiceWalk ? 'Auto' : 'Manual'}
                  </Text>
                </Pressable>
              </View>

              {plan.steps.map((step, idx) => {
                const active = idx === activeStepIdx;
                const isLast = idx === plan.steps.length - 1;
                const locText = getStepTextByLocale(step, locale);
                const etaSec = Math.max(15, Math.round(step.distanceMeters * 1.4));
                const etaDisplay =
                  etaSec >= 60 ? `~${Math.round(etaSec / 60)} min` : `~${etaSec} s`;
                return (
                  <Pressable
                    key={step.id}
                    accessibilityRole="button"
                    onPress={() => {
                      setActiveStepIdx(idx);
                      speakCurrentStep(step);
                    }}
                    style={[
                      styles.timelineStepRow,
                      active
                        ? {
                            backgroundColor: isDark ? 'rgba(37,99,235,0.14)' : '#EFF6FF',
                            borderColor: '#93C5FD',
                          }
                        : { borderColor: 'transparent' },
                    ]}
                  >
                    <View style={styles.timelineRail}>
                      <View
                        style={[
                          styles.timelineNumCircle,
                          {
                            backgroundColor: active ? '#2563EB' : '#3B82F6',
                          },
                        ]}
                      >
                        <Text style={styles.timelineNumText}>{idx + 1}</Text>
                      </View>
                      {!isLast ? <View style={styles.timelineLine} /> : null}
                    </View>

                    <View
                      style={[
                        styles.stepIconBox,
                        { backgroundColor: isDark ? '#27272A' : '#F1F5F9' },
                      ]}
                    >
                      <Ionicons
                        name={getTurnIcon(step.turnType)}
                        size={17}
                        color={colors.textPrimary}
                      />
                    </View>

                    <View style={styles.stepTextCol}>
                      <Text style={[styles.stepHead, { color: colors.textPrimary }]}>
                        {locText.headline}
                      </Text>
                      <Text
                        numberOfLines={2}
                        style={[styles.stepSub, { color: colors.textSecondary }]}
                      >
                        {locText.voice}
                      </Text>
                    </View>

                    <View style={styles.stepRightMeta}>
                      <Text style={[styles.stepDistText, { color: colors.textPrimary }]}>
                        {step.distanceMeters} m
                      </Text>
                      <Text style={[styles.stepEtaText, { color: colors.textSecondary }]}>
                        {etaDisplay}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            <StationGatesCard stationName={target.stationName} gates={target.gates} />
          </View>
        </ScrollView>

        {/* FIXED BOTTOM 3-BUTTON DOCK: AR MODE, VOICE GUIDE, START NAVIGATION */}
        <View
          style={[
            styles.bottomActionDock,
            { backgroundColor: colors.surface, borderTopColor: colors.border },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="AR Mode"
            onPress={() => setViewMode((m) => (m === 'ar' ? '2d' : 'ar'))}
            style={[
              styles.dockSecondaryBtn,
              {
                backgroundColor: viewMode === 'ar' ? '#EFF6FF' : colors.chipSurface,
                borderColor: viewMode === 'ar' ? '#2563EB' : colors.border,
              },
            ]}
          >
            <Ionicons
              name={viewMode === 'ar' ? 'map-outline' : 'scan-outline'}
              size={15}
              color={viewMode === 'ar' ? '#2563EB' : colors.textPrimary}
            />
            <Text
              numberOfLines={1}
              style={[
                styles.dockSecondaryText,
                { color: viewMode === 'ar' ? '#2563EB' : colors.textPrimary },
              ]}
            >
              {viewMode === 'ar' ? '2D Map' : 'AR Mode'}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Voice Guide"
            onPress={() => {
              if (!voiceEnabled) {
                onToggleVoice();
              }
              const targetStep = currentStep ?? plan.steps[0];
              if (targetStep) {
                speakGuidance(getStepTextByLocale(targetStep, locale).voice, locale, true);
              }
            }}
            style={[
              styles.dockSecondaryBtn,
              { backgroundColor: colors.chipSurface, borderColor: colors.border },
            ]}
          >
            <Ionicons name="volume-high-outline" size={16} color={colors.textPrimary} />
            <Text
              numberOfLines={1}
              style={[styles.dockSecondaryText, { color: colors.textPrimary }]}
            >
              Voice Guide
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Start Navigation"
            onPress={() => {
              setManualStartUnlocked(true);
              setAutoVoiceWalk(true);
              if (!voiceEnabled) onToggleVoice();
              setActiveStepIdx(0);
              if (currentGeoPoint) {
                setWalkStartCoords(currentGeoPoint);
                setWalkTrail([currentGeoPoint]);
              }
              setStreetPanCenter(null);
              setLiveZoom(notYetAtInterchange ? 14 : 17);
              speakGuidance(
                plan.steps[0] ? getStepTextByLocale(plan.steps[0], locale).voice : '',
                locale,
                true,
              );
            }}
            style={styles.dockPrimaryBtn}
          >
            <Ionicons name="navigate" size={15} color="#FFFFFF" />
            <Text numberOfLines={1} style={styles.dockPrimaryText}>
              Start Navigation
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  iconBtn: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitleWrap: {
    flex: 1,
    alignItems: 'center',
  },
  topTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  topKicker: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
  voiceBtn: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeSwitchRow: {
    flexDirection: 'row',
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: radii.pill,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    minHeight: 38,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  modeTabText: {
    fontSize: 13,
    fontWeight: '700',
  },
  scrollBody: {
    paddingBottom: spacing.md,
  },
  heroMapContainer: {
    height: 256,
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
  },
  heroMapCanvas: {
    flex: 1,
    position: 'relative',
  },
  startCalloutWrap: {
    position: 'absolute',
    top: 12,
    left: 14,
    alignItems: 'flex-start',
    gap: 4,
    zIndex: 15,
  },
  startBadgeDark: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  startBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  startPfPill: {
    backgroundColor: 'rgba(255,255,255,0.96)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  startPfText: {
    color: '#0F172A',
    fontSize: 11,
    fontWeight: '800',
  },
  toCalloutCard: {
    position: 'absolute',
    right: 14,
    bottom: 34,
    backgroundColor: 'rgba(15,23,42,0.92)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 2,
    minWidth: 102,
    zIndex: 15,
  },
  toCalloutKicker: {
    color: '#CBD5E1',
    fontSize: 10,
    fontWeight: '700',
  },
  toCalloutPf: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  toLinePill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
    marginTop: 2,
  },
  toLineText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  mapToolsStack: {
    position: 'absolute',
    top: 14,
    right: 12,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    zIndex: 20,
  },
  mapToolBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapToolDivider: {
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  mapTool3DText: {
    fontSize: 12,
    fontWeight: '800',
  },
  mapBottomLeftDock: {
    position: 'absolute',
    left: 14,
    bottom: 28,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
    zIndex: 20,
  },
  mapLocateCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scaleBarWrap: {
    gap: 2,
    paddingBottom: 2,
  },
  scaleLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: 124,
  },
  scaleText: {
    color: '#0F172A',
    fontSize: 9.5,
    fontWeight: '800',
  },
  scaleLine: {
    width: 124,
    height: 5,
    borderBottomWidth: 1.8,
    borderColor: '#0F172A',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  scaleTick: {
    width: 1.5,
    height: 5,
    backgroundColor: '#0F172A',
  },
  arViewportWrap: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
  },
  arViewport: {
    height: 280,
    borderRadius: radii.lg,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  arPermissionFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: 8,
  },
  arFallbackTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  arFallbackBody: {
    color: '#CBD5E1',
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
  },
  enableCamBtn: {
    marginTop: 4,
    backgroundColor: '#2563EB',
    borderRadius: radii.pill,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  enableCamText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  arHudOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'space-between',
    padding: spacing.sm + 2,
    backgroundColor: 'rgba(15,23,42,0.28)',
  },
  arTopPills: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  hudChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15,23,42,0.82)',
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  hudChipText: {
    color: '#F8FAFC',
    fontSize: 11.5,
    fontWeight: '700',
  },
  arExitCornerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15,23,42,0.88)',
    borderRadius: radii.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  arCornerBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  arDirectionChevronCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: 'rgba(15,23,42,0.88)',
    borderRadius: radii.lg,
    borderWidth: 2,
    padding: spacing.sm + 2,
  },
  arArrowCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arDirBody: {
    flex: 1,
    gap: 2,
  },
  arDirHeadline: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
  arDirSub: {
    color: '#CBD5E1',
    fontSize: 12,
    lineHeight: 17,
  },
  arSafetyNote: {
    color: '#E2E8F0',
    fontSize: 10.5,
    textAlign: 'center',
    backgroundColor: 'rgba(15,23,42,0.72)',
    borderRadius: radii.sm,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  bottomSheetSurface: {
    marginTop: -18,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingHorizontal: spacing.md,
    paddingTop: 10,
    paddingBottom: spacing.lg,
    gap: 12,
  },
  sheetGrabber: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    marginBottom: 2,
  },
  transferStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 7,
  },
  lineTag: {
    borderRadius: radii.pill,
    paddingHorizontal: 11,
    paddingVertical: 4,
  },
  lineTagText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  stripSpacer: {
    flex: 1,
  },
  metaPill: {
    borderRadius: radii.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  metaPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  platformRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pfCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  pfCardTextCol: {
    flex: 1,
    minWidth: 0,
  },
  pfCardLabel: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  pfCardValue: {
    fontSize: 13.5,
    fontWeight: '800',
    marginTop: 1,
  },
  approachStopsCard: {
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  approachHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  approachBadge: {
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  approachBadgeText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '800',
  },
  approachTitle: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '800',
  },
  approachEta: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  approachStopsList: {
    gap: 5,
    paddingLeft: 4,
  },
  approachStopChipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  approachStopDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  approachStopName: {
    fontSize: 12,
    flex: 1,
  },
  walkTrackerCard: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 7,
  },
  walkTrackerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  walkDirectionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
    minWidth: 0,
  },
  walkStatusDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  walkStatusTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    flex: 1,
  },
  walkBearingText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  splitProgressTrack: {
    flexDirection: 'row',
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: '#E2E8F0',
  },
  splitProgressGrey: {
    backgroundColor: '#94A3B8',
    height: '100%',
  },
  splitProgressBlue: {
    backgroundColor: '#2563EB',
    height: '100%',
  },
  walkMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  walkMetricGrey: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  walkMetricBlue: {
    color: '#2563EB',
    fontSize: 11.5,
    fontWeight: '800',
  },
  gpsBarPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  gpsPulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#22C55E',
  },
  gpsStatusText: {
    fontSize: 11.5,
    fontWeight: '600',
    flex: 1,
  },
  stepsSection: {
    gap: 4,
    marginTop: 2,
  },
  stepsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  stepsSectionTitle: {
    fontSize: 15.5,
    fontWeight: '800',
  },
  stepsSectionSub: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  autoMiniPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radii.pill,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  autoMiniText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  timelineStepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 14,
    borderWidth: 1,
  },
  timelineRail: {
    width: 24,
    alignItems: 'center',
    alignSelf: 'stretch',
    justifyContent: 'center',
    position: 'relative',
  },
  timelineNumCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  timelineNumText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  timelineLine: {
    position: 'absolute',
    top: '50%',
    bottom: -14,
    width: 2,
    backgroundColor: '#DBEAFE',
    zIndex: 1,
  },
  stepIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  stepHead: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  stepSub: {
    fontSize: 11.5,
    lineHeight: 15.5,
  },
  stepRightMeta: {
    alignItems: 'flex-end',
    gap: 2,
  },
  stepDistText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  stepEtaText: {
    fontSize: 11,
    fontWeight: '600',
  },
  bottomActionDock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  dockSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    minHeight: 42,
  },
  dockSecondaryText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  dockPrimaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#1D4ED8',
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 42,
  },
  dockPrimaryText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
});
