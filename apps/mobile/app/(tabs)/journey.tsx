import { Ionicons } from '@expo/vector-icons';
import type { GeoPoint } from '@metroai/domain';
import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CoachCrowdStrip } from '../../src/components/CoachCrowdStrip';
import { GlassCard } from '../../src/components/GlassCard';
import { LiveTrackingMapCard } from '../../src/components/LiveTrackingMapCard';
import { ProvenanceBadge } from '../../src/components/ProvenanceBadge';
import { RouteTimelineView } from '../../src/components/RouteTimelineView';
import { StateView } from '../../src/components/StateView';
import {
  formatDistanceCompact,
  formatSpeedKmh,
  getLineBadgeStyle,
  matchLiveJourneyProgress,
  resolveLegPlatformDisplay,
} from '../../src/features/journey/route-helpers';
import { useNearbyStations } from '../../src/features/nearby/useNearbyStations';
import { useCityDirectory } from '../../src/features/stations/useCityStations';
import { useResponsiveLayout } from '../../src/hooks/useResponsiveLayout';
import { useTranslation } from '../../src/hooks/useTranslation';
import { expoPermissionAdapter } from '../../src/services/permissions-adapter';
import { buildInterchangeVoicePrompt, stopVoiceGuidance } from '../../src/services/voice-guidance';
import { useSessionStore } from '../../src/state/session-store';
import { useThemeColors } from '../../src/theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../../src/theme/tokens';

export default function ActiveJourneyScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const { t } = useTranslation();
  const metrics = useResponsiveLayout();
  const backdropRef = useRef<ComponentRef<typeof View> | null>(null);
  const fullScreenFrame = {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    width: metrics.width,
    height: metrics.height,
  };

  const cityCode = useSessionStore((s) => s.selectedCityCode);
  const locale = useSessionStore((s) => s.locale);
  const requireStepFree = useSessionStore((s) => s.requireStepFree);
  const activeJourneyOption = useSessionStore((s) => s.activeJourneyOption);
  const savedRoutes = useSessionStore((s) => s.savedRoutes);
  const startJourney = useSessionStore((s) => s.startJourney);
  const setPlanStations = useSessionStore((s) => s.setPlanStations);
  const stopJourney = useSessionStore((s) => s.stopJourney);

  const cachedCoords = useSessionStore((s) => s.lastKnownCoords);
  const setLastKnownCoords = useSessionStore((s) => s.setLastKnownCoords);
  const manualStationId = useSessionStore((s) => s.userConfirmedStationId);
  const setManualStationId = useSessionStore((s) => s.confirmStation);
  const voiceEnabled = useSessionStore((s) => s.voiceGuidanceEnabled);
  const toggleVoiceGuidance = useSessionStore((s) => s.toggleVoiceGuidance);
  const openInterchangeGuide = useSessionStore((s) => s.openInterchangeGuide);
  const [liveCoords, setLiveCoords] = useState<GeoPoint | null>(() =>
    cachedCoords ? { lat: cachedCoords.lat, lng: cachedCoords.lng } : null,
  );
  const [rawSpeedMps, setRawSpeedMps] = useState<number | null>(
    () => cachedCoords?.speedMps ?? null,
  );
  const [locationPermDenied, setLocationPermDenied] = useState(false);
  const [scanningGps, setScanningGps] = useState(false);
  const [lastVoiceLine, setLastVoiceLine] = useState<string | null>(null);
  const [mapCollapsed, setMapCollapsed] = useState(false);
  const [mapExpanded, setMapExpanded] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);

  const handleTrackingScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = event.nativeEvent.contentOffset.y;
    if (y > 56 && !mapCollapsed) {
      setMapCollapsed(true);
    } else if (y <= 14 && mapCollapsed) {
      setMapCollapsed(false);
    }
  };

  const revealLiveMapFromTopBar = () => {
    setMapCollapsed(false);
    setMapExpanded((prev) => (mapCollapsed ? false : !prev));
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    void refreshGpsOnce(true);
  };

  const refreshGpsOnce = async (requestPerm: boolean) => {
    setScanningGps(true);
    try {
      let status = await expoPermissionAdapter.getForegroundLocationStatus();
      if (requestPerm && status !== 'foreground_only' && status !== 'precise_granted') {
        status = await expoPermissionAdapter.requestForegroundLocation();
      }
      if (status !== 'foreground_only' && status !== 'precise_granted') {
        setLocationPermDenied(true);
        return;
      }
      setLocationPermDenied(false);
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const nextPoint = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setLiveCoords(nextPoint);
      setRawSpeedMps(pos.coords.speed ?? null);
      setLastKnownCoords({
        lat: nextPoint.lat,
        lng: nextPoint.lng,
        speedMps: pos.coords.speed ?? null,
        updatedAt: Date.now(),
      });
    } catch {
      const fallbackCoords = await expoPermissionAdapter.getCurrentCoords();
      if (fallbackCoords) {
        setLiveCoords(fallbackCoords);
        setLastKnownCoords({
          lat: fallbackCoords.lat,
          lng: fallbackCoords.lng,
          speedMps: null,
          updatedAt: Date.now(),
        });
      }
    } finally {
      setScanningGps(false);
    }
  };

  useEffect(() => {
    let active = true;
    let watchSub: Location.LocationSubscription | null = null;

    const startGpsWatch = async () => {
      let status = await expoPermissionAdapter.getForegroundLocationStatus();
      if (status !== 'foreground_only' && status !== 'precise_granted') {
        status = await expoPermissionAdapter.requestForegroundLocation();
      }
      if (!active) return;

      if (status !== 'foreground_only' && status !== 'precise_granted') {
        setLocationPermDenied(true);
        return;
      }
      setLocationPermDenied(false);

      if (!cachedCoords || Date.now() - cachedCoords.updatedAt >= 45_000) {
        const initial = await expoPermissionAdapter.getCurrentCoords();
        if (active && initial) {
          setLiveCoords(initial);
          setLastKnownCoords({
            lat: initial.lat,
            lng: initial.lng,
            speedMps: null,
            updatedAt: Date.now(),
          });
        }
      }

      try {
        watchSub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 5_000,
            distanceInterval: 35,
          },
          (loc) => {
            if (!active) return;
            const nextPoint = { lat: loc.coords.latitude, lng: loc.coords.longitude };
            setLiveCoords(nextPoint);
            setRawSpeedMps(loc.coords.speed ?? null);
            setLastKnownCoords({
              lat: nextPoint.lat,
              lng: nextPoint.lng,
              speedMps: loc.coords.speed ?? null,
              updatedAt: Date.now(),
            });
          },
        );
      } catch {
        // Fallback when underground or on simulator
      }
    };

    void startGpsWatch();
    return () => {
      active = false;
      watchSub?.remove();
      stopVoiceGuidance();
    };
  }, []);

  const nearbyQuery = useNearbyStations({
    cityCode,
    lat: liveCoords?.lat ?? null,
    lng: liveCoords?.lng ?? null,
    stepFreeOnly: requireStepFree,
  });
  const directoryQuery = useCityDirectory(cityCode, Boolean(activeJourneyOption));

  const liveMatch = useMemo(() => {
    if (!activeJourneyOption) return null;
    return matchLiveJourneyProgress({
      option: activeJourneyOption,
      userCoords: liveCoords,
      manualStationId,
    });
  }, [activeJourneyOption, liveCoords, manualStationId]);

  const speedTelemetry = useMemo(() => formatSpeedKmh(rawSpeedMps), [rawSpeedMps]);

  const activeLeg = useMemo(() => {
    if (!activeJourneyOption) return null;
    if (liveMatch?.currentStop) {
      return (
        activeJourneyOption.legs[liveMatch.currentStop.legIndex] ??
        activeJourneyOption.legs.find((l) => l.mode === 'metro') ??
        null
      );
    }
    return activeJourneyOption.legs.find((l) => l.mode === 'metro') ?? null;
  }, [activeJourneyOption, liveMatch?.currentStop]);

  // Record latest interchange voice preview line when approaching interchange (global watcher opens map + speaks)
  useEffect(() => {
    if (!liveMatch || !liveMatch.isApproachingInterchange || !liveMatch.upcomingInterchange) {
      return;
    }
    const ic = liveMatch.upcomingInterchange;
    const toStyle = getLineBadgeStyle(
      ic.transferToLineId,
      ic.transferToLineName,
      ic.transferToLineColorHex,
    );
    const voiceText = buildInterchangeVoicePrompt({
      stationName: ic.name,
      targetLineLabel: toStyle.label,
      towards: ic.transferToTowards,
      stepInstruction:
        locale === 'hi'
          ? 'इंटरचेंज कॉरिडोर की ओर दाएं मुड़ें और रंगीन लाइन फॉलो करें।'
          : 'Turn right toward interchange escalators and follow colored floor lines.',
      locale,
    });
    setLastVoiceLine(voiceText);
  }, [liveMatch, locale]);

  const nearestRadarStation = nearbyQuery.data?.[0] ?? null;

  const currentLineStyle = getLineBadgeStyle(
    activeLeg?.lineId ?? null,
    activeLeg?.lineName,
    activeLeg?.lineColorHex,
  );

  const openMapForStop = () => {
    if (!liveMatch) return;
    const stop =
      liveMatch.upcomingInterchange ?? liveMatch.currentStop ?? liveMatch.timelineStops[0];
    if (!stop) return;
    openInterchangeGuide({
      stationId: stop.stationId,
      stationName: stop.name,
      stationLocation: stop.location,
      fromLineId: stop.lineId,
      fromLineName: stop.lineName,
      fromLineColorHex: stop.lineColorHex,
      fromPlatformLabel: resolveLegPlatformDisplay(activeLeg, directoryQuery.data).shortLabel,
      toLineId: stop.transferToLineId,
      toLineName: stop.transferToLineName,
      toLineColorHex: stop.transferToLineColorHex,
      towards: stop.transferToTowards ?? stop.towards,
      walkMinutes: stop.transferWalkMinutes || 2,
      gates: stop.gates,
      stepFree: activeJourneyOption?.stepFreeVerified ?? false,
    });
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <BlurTargetView ref={backdropRef} style={fullScreenFrame}>
        <LinearGradient
          colors={[colors.backgroundSoft, colors.background, colors.backgroundSoft]}
          style={fullScreenFrame}
        />
      </BlurTargetView>

      <SafeAreaView
        style={[
          styles.safeArea,
          { paddingHorizontal: metrics.horizontalPadding, gap: metrics.sectionGap },
        ]}
        edges={['top', 'left', 'right']}
      >
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
              {t('tabJourney')}
            </Text>
            <Text numberOfLines={1} style={[typography.caption, { color: colors.textSecondary }]}>
              {activeJourneyOption ? currentLineStyle.label : `${cityCode.toUpperCase()} Live Mode`}
            </Text>
          </View>

          <View style={styles.headerRight}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Toggle live GPS tracking map"
              onPress={revealLiveMapFromTopBar}
              style={[styles.gpsScanBtn, { backgroundColor: colors.accent }]}
            >
              <Ionicons name="map" size={14} color="#FFFFFF" />
              <Text style={[typography.caption, { color: '#FFFFFF', fontWeight: '800' }]}>
                {mapCollapsed ? 'Show Map' : mapExpanded ? 'Compact' : 'Map'}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => void refreshGpsOnce(true)}
              style={[styles.gpsScanBtn, { backgroundColor: colors.accentSoft }]}
            >
              <Ionicons name="locate" size={14} color={colors.accent} />
              <Text style={[typography.caption, { color: colors.accent, fontWeight: '700' }]}>
                {scanningGps ? 'GPS...' : 'Locate'}
              </Text>
            </Pressable>

            {activeJourneyOption ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setManualStationId(null);
                  setLastVoiceLine(null);
                  stopVoiceGuidance();
                  stopJourney();
                }}
                style={[styles.endBtn, { backgroundColor: colors.dangerBg }]}
              >
                <Text style={[typography.caption, { color: colors.dangerText, fontWeight: '700' }]}>
                  End
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        {/* ZOMATO / SWIGGY STYLE COLLAPSIBLE LIVE GPS TRACKING MAP */}
        <LiveTrackingMapCard
          mode={activeJourneyOption ? 'active' : 'radar'}
          collapsed={mapCollapsed}
          expanded={mapExpanded}
          lineColor={currentLineStyle.stripe}
          lineLabel={currentLineStyle.label}
          stops={liveMatch?.timelineStops ?? []}
          currentStopIndex={liveMatch?.currentStopIndex ?? null}
          userCoords={liveCoords}
          nearbyStations={nearbyQuery.data ?? []}
          speedLabel={speedTelemetry.isReliable ? speedTelemetry.label : 'GPS tracking'}
          etaLabel={
            liveMatch?.destinationEtaClock
              ? `ETA ${liveMatch.destinationEtaClock}`
              : 'Standby Radar'
          }
          distanceToStopMeters={liveMatch?.distanceToCurrentMeters ?? null}
          currentStopName={liveMatch?.currentStop?.name ?? null}
          nextStopName={liveMatch?.nextStop?.name ?? null}
          onToggleExpand={() => setMapExpanded((v) => !v)}
          onToggleCollapse={() => setMapCollapsed((v) => !v)}
          onPressGpsScan={() => void refreshGpsOnce(true)}
          onPressOpenInterchange={openMapForStop}
        />

        {!activeJourneyOption ? (
          <ScrollView
            ref={scrollRef}
            onScroll={handleTrackingScroll}
            scrollEventThrottle={16}
            style={styles.scroll}
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: metrics.tabBarClearance + 26 },
            ]}
            showsVerticalScrollIndicator={false}
          >
            <GlassCard
              blurTarget={backdropRef}
              accentBottomColor={colors.accent}
              contentStyle={styles.radarCard}
            >
              <View style={styles.radarHeader}>
                <View style={styles.radarTitleWrap}>
                  <View style={[styles.radarIconBox, { backgroundColor: colors.accentSoft }]}>
                    <Ionicons name="radio" size={18} color={colors.accent} />
                  </View>
                  <View>
                    <Text style={[styles.radarTitle, { color: colors.textPrimary }]}>
                      Live Metro Radar
                    </Text>
                    <Text style={[typography.caption, { color: colors.textSecondary }]}>
                      Detect nearest station automatically
                    </Text>
                  </View>
                </View>
                <View style={[styles.speedBadge, { backgroundColor: colors.accentSoft }]}>
                  <Text style={[typography.caption, { color: colors.accent, fontWeight: '800' }]}>
                    {speedTelemetry.isReliable ? speedTelemetry.label : 'Standby'}
                  </Text>
                </View>
              </View>

              {locationPermDenied ? (
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  Location permission is disabled. Tap Inside Metro above to grant access, or plan
                  your route manually.
                </Text>
              ) : nearestRadarStation ? (
                <View style={styles.detectedBox}>
                  <View style={styles.detectedRow}>
                    <View style={styles.detectedTextCol}>
                      <Text style={[typography.caption, { color: colors.textSecondary }]}>
                        NEAREST STATION ({formatDistanceCompact(nearestRadarStation.distanceMeters)}
                        )
                      </Text>
                      <Text
                        numberOfLines={2}
                        style={[styles.detectedStationName, { color: colors.textPrimary }]}
                      >
                        {nearestRadarStation.station.name}
                      </Text>
                    </View>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setPlanStations(nearestRadarStation.station.stationId, '');
                      router.push('/(tabs)/plan');
                    }}
                    style={[styles.planFromHereBtn, { backgroundColor: colors.accent }]}
                  >
                    <Ionicons name="navigate" size={16} color="#FFFFFF" />
                    <Text style={styles.planFromHereText}>Boarded here · Pick Destination</Text>
                  </Pressable>
                </View>
              ) : (
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  {liveCoords
                    ? `Scanning ${cityCode.toUpperCase()} stations near your GPS position...`
                    : 'Waiting for GPS signal (tap Inside Metro or pick stations in Plan).'}
                </Text>
              )}
            </GlassCard>

            {savedRoutes.length > 0 ? (
              <GlassCard blurTarget={backdropRef} contentStyle={styles.savedSectionCard}>
                <Text style={[typography.heading, { color: colors.textPrimary }]}>
                  Resume Saved Commute
                </Text>
                {savedRoutes.slice(0, 3).map((route) => {
                  const first = route.legs[0];
                  const last = route.legs[route.legs.length - 1];
                  return (
                    <Pressable
                      key={route.routeId}
                      accessibilityRole="button"
                      onPress={() => startJourney(route)}
                      style={[styles.resumeRow, { borderColor: colors.border }]}
                    >
                      <View style={styles.resumeTextCol}>
                        <Text
                          numberOfLines={1}
                          style={[styles.resumeTitle, { color: colors.textPrimary }]}
                        >
                          {first?.fromStationName ?? ''} → {last?.toStationName ?? ''}
                        </Text>
                        <Text style={[typography.caption, { color: colors.textSecondary }]}>
                          {route.totalEstimatedMinutes} min · {route.interchangeCount} interchanges
                        </Text>
                      </View>
                      <View style={[styles.startBadge, { backgroundColor: colors.accent }]}>
                        <Text style={styles.startBadgeText}>Start</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </GlassCard>
            ) : null}

            <GlassCard blurTarget={backdropRef} contentStyle={styles.emptyBox}>
              <StateView
                kind="empty"
                title={t('journeyEmptyTitle')}
                message={t('journeyEmptyBody')}
                actionLabel={t('tabPlan')}
                onAction={() => router.push('/(tabs)/plan')}
              />
            </GlassCard>
          </ScrollView>
        ) : (
          <ScrollView
            ref={scrollRef}
            onScroll={handleTrackingScroll}
            scrollEventThrottle={16}
            style={styles.scroll}
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: metrics.tabBarClearance + 26 },
            ]}
            showsVerticalScrollIndicator={false}
          >
            {/* 1. TOP EXECUTIVE COCKPIT: LINE, PLATFORM, 3-METRIC DASHBOARD, STATION TRACKER & CABIN GUIDE */}
            <GlassCard
              blurTarget={backdropRef}
              accentBottomColor={currentLineStyle.stripe}
              contentStyle={styles.cockpitCard}
            >
              <View style={styles.topLineRow}>
                <View style={[styles.activeLinePill, { backgroundColor: currentLineStyle.stripe }]}>
                  <Text style={styles.activeLinePillText}>
                    {currentLineStyle.label.toUpperCase()}
                  </Text>
                </View>

                <View style={[styles.platformPill, { borderColor: colors.border }]}>
                  <Ionicons name="albums-outline" size={12} color={colors.accent} />
                  <Text
                    style={[typography.caption, { color: colors.textPrimary, fontWeight: '700' }]}
                  >
                    {resolveLegPlatformDisplay(activeLeg, directoryQuery.data).shortLabel}
                  </Text>
                </View>

                <ProvenanceBadge
                  provenance={{
                    confidence:
                      liveMatch?.inferenceConfidence === 'user_confirmed'
                        ? 'user_confirmed'
                        : liveMatch?.inferenceConfidence === 'estimated'
                          ? 'estimated'
                          : 'unavailable',
                    source:
                      liveMatch?.inferenceConfidence === 'user_confirmed'
                        ? 'user_input'
                        : 'device_sensor',
                    sourceId: 'live-gps-tracker',
                    observedAt: new Date().toISOString(),
                  }}
                />
              </View>

              {/* RESPONSIVE 3-COLUMN LIVE TELEMETRY STRIP */}
              <View style={styles.kpiRow}>
                <View style={[styles.kpiBox, { borderColor: colors.border }]}>
                  <Text style={styles.kpiLabel}>SPEED</Text>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.kpiValue,
                      {
                        color: colors.textPrimary,
                        fontSize: metrics.isCompactWidth ? 13 : 14.5,
                      },
                    ]}
                  >
                    {speedTelemetry.isReliable ? speedTelemetry.label : '-- km/h'}
                  </Text>
                </View>
                <View style={[styles.kpiBox, { borderColor: colors.border }]}>
                  <Text style={styles.kpiLabel}>LEFT</Text>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.kpiValue,
                      {
                        color: colors.textPrimary,
                        fontSize: metrics.isCompactWidth ? 13 : 14.5,
                      },
                    ]}
                  >
                    {liveMatch?.remainingStopsCount ?? 0} stops
                  </Text>
                </View>
                <View style={[styles.kpiBox, { borderColor: colors.border }]}>
                  <Text style={styles.kpiLabel}>ARRIVAL ETA</Text>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.kpiValue,
                      {
                        color: colors.accent,
                        fontSize: metrics.isCompactWidth ? 13 : 14.5,
                      },
                    ]}
                  >
                    {liveMatch?.destinationEtaClock ?? '--'}
                  </Text>
                </View>
              </View>

              {/* FULL-WIDTH CURRENT -> NEXT STOP BLOCK (NO CRAMPED TRUNCATION) */}
              <View style={[styles.stationStatusBox, { borderColor: colors.border }]}>
                <View style={styles.stopTrackRow}>
                  <View style={styles.railIconCol}>
                    <View
                      style={[styles.activeDot, { backgroundColor: currentLineStyle.stripe }]}
                    />
                    <View
                      style={[styles.connectorDash, { backgroundColor: currentLineStyle.stripe }]}
                    />
                  </View>
                  <View style={styles.stopInfoCol}>
                    <Text style={[typography.caption, { color: colors.textSecondary }]}>
                      CURRENT STOP
                    </Text>
                    <Text
                      numberOfLines={2}
                      style={[styles.stationHeadline, { color: colors.textPrimary }]}
                    >
                      {liveMatch?.currentStop?.name ?? 'Tap any stop below (underground)'}
                    </Text>
                  </View>
                </View>

                <View style={styles.stopTrackRow}>
                  <View style={styles.railIconCol}>
                    <Ionicons name="navigate-circle" size={16} color={colors.accent} />
                  </View>
                  <View style={styles.stopInfoCol}>
                    <View style={styles.nextHeaderRow}>
                      <Text style={[typography.caption, { color: colors.textSecondary }]}>
                        NEXT STOP
                      </Text>
                      <Text
                        style={[typography.caption, { color: colors.accent, fontWeight: '700' }]}
                      >
                        {liveMatch?.nextStopEtaMinutes
                          ? `~${liveMatch.nextStopEtaMinutes} min · ~25s door stop`
                          : 'Destination'}
                      </Text>
                    </View>
                    <Text
                      numberOfLines={2}
                      style={[styles.stationHeadline, { color: colors.textPrimary }]}
                    >
                      {liveMatch?.nextStop ? liveMatch.nextStop.name : 'Final Destination'}
                    </Text>
                  </View>
                </View>
              </View>

              {activeLeg?.coachGuidance ? (
                <CoachCrowdStrip guidance={activeLeg.coachGuidance} compact />
              ) : null}
            </GlassCard>

            {/* 2. VOICE GUIDE & 2D PLATFORM MAP NAVIGATION */}
            <GlassCard blurTarget={backdropRef} contentStyle={styles.voiceCard}>
              <View style={styles.voiceButtonsRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    if (voiceEnabled) stopVoiceGuidance();
                    toggleVoiceGuidance();
                  }}
                  style={[
                    styles.voiceBtn,
                    {
                      backgroundColor: voiceEnabled ? colors.accent : '#E2E8F0',
                    },
                  ]}
                >
                  <Ionicons
                    name={voiceEnabled ? 'volume-high' : 'volume-mute'}
                    size={16}
                    color={voiceEnabled ? '#FFFFFF' : colors.textPrimary}
                  />
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.voiceBtnText,
                      { color: voiceEnabled ? '#FFFFFF' : colors.textPrimary },
                    ]}
                  >
                    {voiceEnabled ? 'Voice Guide On' : 'Voice Muted'}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={openMapForStop}
                  style={[styles.platformMapBtn, { borderColor: colors.accent }]}
                >
                  <Ionicons name="map-outline" size={16} color={colors.accent} />
                  <Text
                    numberOfLines={1}
                    style={[styles.platformMapText, { color: colors.accent }]}
                  >
                    Platform Map & AR
                  </Text>
                </Pressable>
              </View>

              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                {lastVoiceLine
                  ? `Last alert: ${lastVoiceLine}`
                  : 'Voice announces door opening & turns automatically before every interchange.'}
              </Text>
            </GlassCard>

            {/* 3. CLEAN VERTICAL TRACK WITH PLATFORM & GATE ACCESS */}
            <RouteTimelineView
              option={activeJourneyOption}
              blurTarget={backdropRef}
              hideSummaryCard
              hideCoachStrips
              currentStationId={liveMatch?.currentStop?.stationId ?? null}
              onSelectStation={(stId) => setManualStationId(stId)}
              onOpenInterchangeGuide={(target) => openInterchangeGuide(target)}
            />
          </ScrollView>
        )}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safeArea: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  gpsScanBtn: {
    minHeight: 36,
    borderRadius: radii.pill,
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  endBtn: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
    justifyContent: 'center',
  },
  scroll: { flex: 1 },
  scrollContent: {
    gap: spacing.md,
  },
  radarCard: {
    padding: spacing.md,
    gap: spacing.sm + 2,
  },
  radarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  radarTitleWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  radarIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radarTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  speedBadge: {
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  detectedBox: {
    gap: spacing.sm,
  },
  detectedRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  detectedTextCol: {
    flex: 1,
    gap: 2,
  },
  detectedStationName: {
    fontSize: 19,
    fontWeight: '800',
  },
  planFromHereBtn: {
    minHeight: layout.minTouchTarget,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  planFromHereText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  savedSectionCard: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  resumeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.md,
    backgroundColor: 'rgba(255,255,255,0.75)',
    padding: spacing.sm + 2,
  },
  resumeTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  resumeTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  startBadge: {
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  startBadgeText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  cockpitCard: {
    padding: spacing.md,
    gap: spacing.sm + 2,
  },
  topLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  activeLinePill: {
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  activeLinePillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  platformPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,255,255,0.82)',
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 6,
  },
  kpiBox: {
    flex: 1,
    flexBasis: 0,
    borderWidth: 1,
    borderRadius: radii.md,
    backgroundColor: 'rgba(255,255,255,0.78)',
    paddingVertical: 8,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 2,
  },
  kpiLabel: {
    color: '#64748B',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  kpiValue: {
    fontWeight: '800',
  },
  stationStatusBox: {
    borderWidth: 1,
    borderRadius: radii.md,
    backgroundColor: 'rgba(255,255,255,0.82)',
    padding: spacing.sm + 2,
    gap: 6,
  },
  stopTrackRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  railIconCol: {
    width: 18,
    alignItems: 'center',
    paddingTop: 3,
  },
  activeDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  connectorDash: {
    width: 2.5,
    height: 22,
    marginTop: 4,
    borderRadius: 2,
    opacity: 0.45,
  },
  stopInfoCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  nextHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 4,
  },
  stationHeadline: {
    fontSize: 15.5,
    fontWeight: '800',
    lineHeight: 20,
  },
  voiceCard: {
    padding: spacing.sm + 4,
    gap: 6,
  },
  voiceButtonsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  voiceBtn: {
    flex: 1,
    flexBasis: 0,
    minHeight: 40,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  voiceBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  platformMapBtn: {
    flex: 1,
    flexBasis: 0,
    minHeight: 40,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    backgroundColor: 'rgba(255,255,255,0.88)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  platformMapText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  emptyBox: {
    padding: spacing.md,
  },
});
