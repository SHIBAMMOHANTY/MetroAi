import { Ionicons } from '@expo/vector-icons';
import { IndoorRouteResponseSchema, type IndoorRouteResponse } from '@metroai/contracts';
import type { SupportedLocale } from '@metroai/domain';
import { useQuery } from '@tanstack/react-query';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, G, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import {
  buildIndoorShortestPathPlan,
  getStepTextByLocale,
  type FloorplanStep,
  type IndoorGuideMode,
  type InterchangeGuideTarget,
} from '../features/indoor/shortest-path-map';
import {
  computeSlippyMapLayout,
  formatDistanceCompact,
  getLineBadgeStyle,
  haversineDistanceMeters,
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
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [viewMode, setViewMode] = useState<'2d' | 'ar'>('2d');
  const [guideMode, setGuideMode] = useState<IndoorGuideMode>('transfer_or_exit');
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [autoVoiceWalk, setAutoVoiceWalk] = useState(true);
  const [headingDeg, setHeadingDeg] = useState<number | null>(null);
  const [gpsAccuracyMeters, setGpsAccuracyMeters] = useState<number | null>(null);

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

  // Reset modal state on open/target change
  useEffect(() => {
    if (!visible) {
      stopVoiceGuidance();
      return;
    }
    setViewMode('2d');
    setGuideMode('transfer_or_exit');
    setActiveStepIdx(0);
    setAutoVoiceWalk(true);
  }, [visible, target?.stationName, target?.stationId]);

  // Track live GPS position continuously while the interchange shortest-path map is open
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
            timeInterval: 3_000,
            distanceInterval: 5,
          },
          (loc) => {
            if (!active) return;
            setGpsAccuracyMeters(
              loc.coords.accuracy !== null ? Math.round(loc.coords.accuracy) : null,
            );
            setLastKnownCoords({
              lat: loc.coords.latitude,
              lng: loc.coords.longitude,
              speedMps: loc.coords.speed ?? null,
              updatedAt: Date.now(),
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

  // Continuous turn-by-turn voice narration while navigating indoors
  useEffect(() => {
    if (!visible || !plan || !voiceEnabled) {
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

    // Fallback timed pacing if TTS engine callbacks are unavailable in simulator/headless mode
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
  }, [visible, plan, activeStepIdx, voiceEnabled, autoVoiceWalk, locale]);

  if (!target || !plan) return null;

  const activeColor = isInterchange ? toStyle.stripe : fromStyle.stripe;
  const currentStep = plan.steps[Math.min(activeStepIdx, plan.steps.length - 1)] ?? plan.steps[0];
  const currentLocalized = currentStep
    ? getStepTextByLocale(currentStep, locale)
    : { headline: '', voice: '' };
  const polylinePoints = plan.nodes.map((n) => `${n.x},${n.y}`).join(' ');
  const activeNodeIdx = Math.min(activeStepIdx, plan.nodes.length - 1);
  const activeNode = plan.nodes[activeNodeIdx] ?? plan.nodes[0];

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
  const toPlatformText = isInterchange
    ? (target.toPlatformLabel ?? targetPlatformMeta?.platformLabel ?? 'PF 2 (Est.)')
    : 'Exit Gate';
  const nextBoardInMin = targetPlatformMeta?.upcomingMinutes[0] ?? null;

  const liveStationDistanceMeters =
    lastKnownCoords &&
    target.stationLocation &&
    (target.stationLocation.lat !== 0 || target.stationLocation.lng !== 0)
      ? Math.round(
          haversineDistanceMeters(
            { lat: lastKnownCoords.lat, lng: lastKnownCoords.lng },
            target.stationLocation,
          ),
        )
      : null;

  const mapCenter = lastKnownCoords
    ? { lat: lastKnownCoords.lat, lng: lastKnownCoords.lng }
    : (target.stationLocation ?? null);
  const interchangeSlippy = computeSlippyMapLayout({
    points: [
      lastKnownCoords ? { lat: lastKnownCoords.lat, lng: lastKnownCoords.lng } : null,
      target.stationLocation ?? null,
    ],
    width: 320,
    height: 192,
    dark: isDark,
    centerOverride: mapCenter,
    fixedZoom: 16,
  });

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView
        style={[styles.safe, { backgroundColor: colors.background }]}
        edges={['top', 'bottom']}
      >
        <View style={styles.topBar}>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={[
              styles.iconBtn,
              { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
            ]}
          >
            <Ionicons name="close" size={22} color={colors.textPrimary} />
          </Pressable>

          <View style={styles.topTitleWrap}>
            <Text style={[styles.topKicker, { color: colors.textSecondary }]}>
              {isInterchange ? 'SHORTEST INTERCHANGE PATH' : 'SHORTEST EXIT & CAB PATH'}
            </Text>
            <Text style={[styles.topTitle, { color: colors.textPrimary }]} numberOfLines={1}>
              {target.stationName}
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => {
              if (voiceEnabled) stopVoiceGuidance();
              onToggleVoice();
            }}
            style={[
              styles.voiceBtn,
              {
                backgroundColor: voiceEnabled ? '#0F172A' : colors.surface,
                borderColor: colors.border,
                borderWidth: 1,
              },
            ]}
          >
            <Ionicons
              name={voiceEnabled ? 'volume-high' : 'volume-mute'}
              size={18}
              color={voiceEnabled ? '#FFFFFF' : colors.textPrimary}
            />
          </Pressable>
        </View>

        {/* Destination Target Switcher: Platform Transfer / Exit vs Cab Pickup */}
        <View
          style={[
            styles.modeSwitchRow,
            { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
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
              color={guideMode === 'transfer_or_exit' ? '#FFFFFF' : colors.textSecondary}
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
              color={guideMode === 'cab_pickup' ? '#FFFFFF' : colors.textSecondary}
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
          <View style={styles.transferStrip}>
            <View style={[styles.lineTag, { backgroundColor: fromStyle.stripe }]}>
              <Text style={styles.lineTagText}>{fromStyle.label}</Text>
            </View>
            {isInterchange ? (
              <>
                <Ionicons name="arrow-forward" size={16} color={colors.textSecondary} />
                <View style={[styles.lineTag, { backgroundColor: toStyle.stripe }]}>
                  <Text style={styles.lineTagText}>{toStyle.label}</Text>
                </View>
              </>
            ) : null}
            <View
              style={[
                styles.metaPill,
                { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
              ]}
            >
              <Text style={[styles.metaPillText, { color: colors.textPrimary }]}>
                ~{plan.totalDistanceMeters}m · {plan.estimatedMinutes} min
              </Text>
            </View>
          </View>

          {/* LIVE GPS POSITION + PLATFORM NUMBER TRANSFER BANNER */}
          <View
            style={[
              styles.platformGpsBanner,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.platformRow}>
              <View
                style={[
                  styles.pfBadge,
                  { borderColor: fromStyle.stripe, backgroundColor: colors.chipSurface },
                ]}
              >
                <Text style={[styles.pfBadgeLabel, { color: colors.textSecondary }]}>FROM</Text>
                <Text style={[styles.pfBadgeValue, { color: colors.textPrimary }]}>
                  {fromPlatformText}
                </Text>
              </View>
              <Ionicons name="walk" size={16} color={colors.textSecondary} />
              <View
                style={[
                  styles.pfBadge,
                  { borderColor: activeColor, backgroundColor: `${activeColor}18` },
                ]}
              >
                <Text style={[styles.pfBadgeLabel, { color: colors.textSecondary }]}>
                  BOARD PLATFORM
                </Text>
                <Text style={[styles.pfBadgeValue, { color: colors.textPrimary }]}>
                  {toPlatformText}
                  {nextBoardInMin !== null ? ` · ~${nextBoardInMin}m` : ''}
                </Text>
              </View>
            </View>

            <View style={styles.gpsStatusStrip}>
              <View style={styles.gpsPulseDot} />
              <Text
                numberOfLines={1}
                style={[styles.gpsStatusText, { color: colors.textSecondary }]}
              >
                {lastKnownCoords
                  ? `GPS ${lastKnownCoords.lat.toFixed(4)}, ${lastKnownCoords.lng.toFixed(4)}${
                      liveStationDistanceMeters !== null
                        ? ` · ${formatDistanceCompact(liveStationDistanceMeters)} from station`
                        : ''
                    }${gpsAccuracyMeters !== null ? ` (±${gpsAccuracyMeters}m)` : ''}`
                  : 'Waiting for GPS lock inside station concourse...'}
              </Text>
            </View>
          </View>

          {viewMode === '2d' ? (
            <View
              style={[
                styles.mapSectionCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.mapHeaderRow}>
                <View style={styles.mapHeaderLeft}>
                  <Text style={[styles.mapKicker, { color: colors.textSecondary }]}>
                    {plan.sourceKind === 'verified_indoor_graph'
                      ? 'VERIFIED INDOOR SHORTEST PATH'
                      : 'LIVE STREET & PLATFORM PATH'}
                  </Text>
                  <Text
                    style={[styles.mapHeading, { color: colors.textPrimary }]}
                    numberOfLines={1}
                  >
                    Follow highlighted path · ~{plan.totalDistanceMeters}m
                  </Text>
                </View>

                {/* CORNER BUTTON: OPEN AR MODE */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Open AR Mode"
                  onPress={() => setViewMode('ar')}
                  style={[
                    styles.arCornerBtn,
                    { backgroundColor: '#0F172A', borderColor: '#334155' },
                  ]}
                >
                  <Ionicons name="camera" size={14} color="#FFFFFF" />
                  <Text style={styles.arCornerBtnText}>Open AR Mode</Text>
                </Pressable>
              </View>

              <View
                style={[
                  styles.svgMapFrame,
                  {
                    height: 192,
                    backgroundColor: isDark ? '#1E293B' : '#E8EEF5',
                    borderColor: colors.border,
                    borderWidth: 1,
                    position: 'relative',
                  },
                ]}
              >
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
                <Svg
                  width="100%"
                  height={192}
                  viewBox="0 0 320 190"
                  style={StyleSheet.absoluteFill}
                >
                  {/* Longer alternate/decoy corridors so the shortest path stands out */}
                  {plan.decoyEdges.map((edge, idx) => (
                    <Line
                      key={`decoy-${idx}`}
                      x1={edge.x1}
                      y1={edge.y1}
                      x2={edge.x2}
                      y2={edge.y2}
                      stroke="rgba(100,116,139,0.35)"
                      strokeWidth="3"
                      strokeDasharray="5,5"
                    />
                  ))}

                  {/* Outer white casing + Highlighted Shortest Path polyline */}
                  <Polyline
                    points={polylinePoints}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeOpacity={0.9}
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <Polyline
                    points={polylinePoints}
                    fill="none"
                    stroke={activeColor}
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Distance markers on corridor segments */}
                  {plan.nodes.slice(0, -1).map((node, idx) => {
                    const nextNode = plan.nodes[idx + 1];
                    if (!nextNode) return null;
                    const mx = Math.round((node.x + nextNode.x) / 2);
                    const my = Math.round((node.y + nextNode.y) / 2) - 8;
                    const dist = plan.steps[idx]?.distanceMeters ?? 20;
                    return (
                      <G key={`dist-${node.id}`}>
                        <Rect
                          x={mx - 16}
                          y={my - 9}
                          width="32"
                          height="16"
                          rx="8"
                          fill="#0F172A"
                          stroke={activeColor}
                          strokeWidth="1"
                        />
                        <SvgText
                          x={mx}
                          y={my + 2}
                          fontSize="9"
                          fontWeight="700"
                          fill="#F8FAFC"
                          textAnchor="middle"
                        >
                          {dist}m
                        </SvgText>
                      </G>
                    );
                  })}

                  {/* Corridor nodes & live GPS YOU pulse indicator */}
                  {plan.nodes.map((node, idx) => {
                    const isCurrent = idx === activeNodeIdx;
                    const isDone = idx < activeNodeIdx;
                    const isTargetEnd = idx === plan.nodes.length - 1;
                    const captionLabel = isTargetEnd
                      ? `${node.shortLabel} (${toPlatformText})`
                      : node.shortLabel;
                    return (
                      <G key={node.id}>
                        {isCurrent ? (
                          <>
                            <Circle
                              cx={node.x}
                              cy={node.y}
                              r="18"
                              fill="#3B82F6"
                              fillOpacity={0.3}
                            />
                            <Circle
                              cx={node.x}
                              cy={node.y}
                              r="13"
                              fill={activeColor}
                              fillOpacity={0.38}
                            />
                          </>
                        ) : null}
                        <Circle
                          cx={node.x}
                          cy={node.y}
                          r={isCurrent ? '10.5' : '9'}
                          fill={isCurrent ? '#2563EB' : isDone ? activeColor : '#334155'}
                          stroke="#FFFFFF"
                          strokeWidth={isCurrent ? '2.5' : '1.5'}
                        />
                        <SvgText
                          x={node.x}
                          y={node.y + 3.5}
                          fontSize={isCurrent ? '7' : '8.5'}
                          fontWeight="800"
                          fill="#FFFFFF"
                          textAnchor="middle"
                        >
                          {isCurrent ? 'YOU' : idx + 1}
                        </SvgText>
                        <SvgText
                          x={node.x}
                          y={node.y + (node.y < 75 ? -15 : 22)}
                          fontSize="9"
                          fontWeight={isCurrent || isTargetEnd ? '800' : '600'}
                          fill={isCurrent || isTargetEnd ? '#FFFFFF' : '#CBD5E1'}
                          textAnchor="middle"
                        >
                          {captionLabel}
                        </SvgText>
                      </G>
                    );
                  })}
                </Svg>
              </View>

              <View style={styles.mapLegendRow}>
                <Text style={[styles.mapHint, { color: colors.textSecondary }]}>
                  {plan.confidenceNote}
                </Text>
                {activeNode ? (
                  <View
                    style={[
                      styles.nowAtPill,
                      { borderColor: activeColor, backgroundColor: colors.chipSurface },
                    ]}
                  >
                    <View style={[styles.nowAtDot, { backgroundColor: activeColor }]} />
                    <Text style={[styles.nowAtText, { color: colors.textPrimary }]}>
                      {activeNode.label}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          ) : (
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
                    <Text style={styles.arCornerBtnText}>2D Map</Text>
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
          )}

          {/* TURN-BY-TURN SHORTEST PATH STEPS & CONTINUOUS VOICE LOOP CONTROLS */}
          <View
            style={[
              styles.stepsCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth: 1,
              },
            ]}
          >
            <View style={styles.stepsHeader}>
              <View>
                <Text style={[styles.stepsTitle, { color: colors.textPrimary }]}>
                  Turn-by-Turn Voice Commands
                </Text>
                <Text style={[styles.stepsSubtitle, { color: colors.textSecondary }]}>
                  {voiceEnabled && autoVoiceWalk
                    ? 'Auto-guiding each turn in voice'
                    : voiceEnabled
                      ? 'Tap any step to hear turn'
                      : 'Voice muted'}
                </Text>
              </View>

              <View style={styles.voiceActionGroup}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setAutoVoiceWalk((v) => !v)}
                  style={[
                    styles.autoPillBtn,
                    { backgroundColor: autoVoiceWalk ? '#16A34A' : '#64748B' },
                  ]}
                >
                  <Ionicons name={autoVoiceWalk ? 'play' : 'pause'} size={13} color="#FFFFFF" />
                  <Text style={styles.speakBtnText}>{autoVoiceWalk ? 'Auto' : 'Manual'}</Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => speakCurrentStep(currentStep)}
                  style={[styles.speakBtn, { backgroundColor: '#0F172A' }]}
                >
                  <Ionicons name="volume-high" size={14} color="#FFFFFF" />
                  <Text style={styles.speakBtnText}>{locale === 'hi' ? 'सुनें' : 'Speak'}</Text>
                </Pressable>
              </View>
            </View>

            {plan.steps.map((step, idx) => {
              const active = idx === activeStepIdx;
              const locText = getStepTextByLocale(step, locale);
              return (
                <Pressable
                  key={step.id}
                  accessibilityRole="button"
                  onPress={() => {
                    setActiveStepIdx(idx);
                    speakCurrentStep(step);
                  }}
                  style={[
                    styles.stepRow,
                    {
                      borderColor: active ? activeColor : colors.border,
                      backgroundColor: active ? `${activeColor}14` : colors.chipSurface,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.stepBadge,
                      { backgroundColor: active ? activeColor : '#64748B' },
                    ]}
                  >
                    <Text style={styles.stepNum}>{idx + 1}</Text>
                  </View>
                  <View style={styles.stepTextCol}>
                    <Text style={[styles.stepHead, { color: colors.textPrimary }]}>
                      {step.distanceMeters}m · {locText.headline}
                    </Text>
                    <Text style={[styles.stepSub, { color: colors.textSecondary }]}>
                      {locText.voice}
                    </Text>
                  </View>
                  <Ionicons
                    name={getTurnIcon(step.turnType)}
                    size={20}
                    color={active ? colors.textPrimary : colors.textSecondary}
                  />
                </Pressable>
              );
            })}
          </View>

          <StationGatesCard stationName={target.stationName} gates={target.gates} />
        </ScrollView>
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
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  iconBtn: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitleWrap: {
    flex: 1,
    alignItems: 'center',
  },
  topKicker: {
    color: '#93C5FD',
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  topTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
  },
  voiceBtn: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeSwitchRow: {
    flexDirection: 'row',
    marginHorizontal: spacing.md,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: radii.pill,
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
  modeTabActive: {
    backgroundColor: '#2563EB',
  },
  modeTabText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  scrollBody: {
    padding: spacing.md,
    gap: spacing.md,
  },
  transferStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  lineTag: {
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  lineTagText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  metaPill: {
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  metaPillText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '700',
  },
  platformGpsBanner: {
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.3)',
    borderRadius: radii.md,
    padding: spacing.sm + 2,
    gap: 8,
  },
  platformRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pfBadge: {
    flex: 1,
    borderWidth: 1.2,
    borderRadius: radii.md,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  pfBadgeLabel: {
    color: '#93C5FD',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  pfBadgeValue: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
    marginTop: 1,
  },
  gpsStatusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  gpsPulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#22C55E',
  },
  gpsStatusText: {
    color: '#CBD5E1',
    fontSize: 11.5,
    fontWeight: '600',
    flex: 1,
  },
  mapSectionCard: {
    backgroundColor: 'rgba(15, 23, 42, 0.94)',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: 'rgba(147, 197, 253, 0.25)',
    padding: spacing.md,
    gap: spacing.sm,
  },
  mapHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  mapHeaderLeft: {
    flex: 1,
    minWidth: 0,
  },
  mapKicker: {
    color: '#93C5FD',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  mapHeading: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
  arCornerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#2563EB',
    borderWidth: 1,
    borderColor: '#60A5FA',
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  arExitCornerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15,23,42,0.88)',
    borderWidth: 1,
    borderColor: '#60A5FA',
    borderRadius: radii.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  arCornerBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  svgMapFrame: {
    width: '100%',
    borderRadius: radii.md,
    overflow: 'hidden',
  },
  mapLegendRow: {
    gap: 6,
  },
  nowAtPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  nowAtDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  nowAtText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  mapHint: {
    color: '#CBD5E1',
    fontSize: 11.5,
    lineHeight: 16,
  },
  arViewport: {
    height: 300,
    borderRadius: radii.lg,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: 'rgba(147,197,253,0.3)',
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
    backgroundColor: 'rgba(7,14,39,0.28)',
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
  stepsCard: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  stepsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stepsTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  stepsSubtitle: {
    color: '#93C5FD',
    fontSize: 11.5,
    fontWeight: '600',
  },
  voiceActionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  autoPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  speakBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#2563EB',
    borderRadius: radii.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  speakBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1.2,
    borderRadius: radii.md,
    padding: spacing.sm + 2,
  },
  stepBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNum: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  stepTextCol: {
    flex: 1,
    gap: 2,
  },
  stepHead: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  stepSub: {
    color: '#CBD5E1',
    fontSize: 12,
    lineHeight: 17,
  },
});
