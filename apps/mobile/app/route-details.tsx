import { Ionicons } from '@expo/vector-icons';
import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GlassCard } from '../src/components/GlassCard';
import { LiveTrackingMapCard } from '../src/components/LiveTrackingMapCard';
import { MetroOperatingStatusBanner } from '../src/components/MetroOperatingStatusBanner';
import { RouteTimelineView } from '../src/components/RouteTimelineView';
import { StateView } from '../src/components/StateView';
import {
  evaluateMetroServiceStatus,
  getLineBadgeStyle,
  matchLiveJourneyProgress,
} from '../src/features/journey/route-helpers';
import { PrimaryPillButton } from '../src/features/onboarding/OnboardingChrome';
import { useResponsiveLayout } from '../src/hooks/useResponsiveLayout';
import { useTranslation } from '../src/hooks/useTranslation';
import { expoPermissionAdapter } from '../src/services/permissions-adapter';
import { useSessionStore } from '../src/state/session-store';
import { useThemeColors } from '../src/theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../src/theme/tokens';

export default function RouteDetailsScreen() {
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

  const selectedRouteOption = useSessionStore((s) => s.selectedRouteOption);
  const savedRoutes = useSessionStore((s) => s.savedRoutes);
  const lastKnownCoords = useSessionStore((s) => s.lastKnownCoords);
  const setLastKnownCoords = useSessionStore((s) => s.setLastKnownCoords);
  const userConfirmedStationId = useSessionStore((s) => s.userConfirmedStationId);
  const confirmStation = useSessionStore((s) => s.confirmStation);
  const startJourney = useSessionStore((s) => s.startJourney);
  const toggleSavedRoute = useSessionStore((s) => s.toggleSavedRoute);
  const openInterchangeGuide = useSessionStore((s) => s.openInterchangeGuide);
  const promptedInterchangeKeys = useSessionStore((s) => s.promptedInterchangeKeys);
  const markInterchangePrompted = useSessionStore((s) => s.markInterchangePrompted);

  useEffect(() => {
    const fresh = lastKnownCoords !== null && Date.now() - lastKnownCoords.updatedAt < 45_000;
    if (fresh) return;
    let active = true;
    const checkSilentLocation = async () => {
      const status = await expoPermissionAdapter.getForegroundLocationStatus();
      if (!active || (status !== 'foreground_only' && status !== 'precise_granted')) return;
      const pos = await expoPermissionAdapter.getCurrentCoords();
      if (active && pos) {
        setLastKnownCoords({ lat: pos.lat, lng: pos.lng, speedMps: null, updatedAt: Date.now() });
      }
    };
    void checkSilentLocation();
    return () => {
      active = false;
    };
  }, [lastKnownCoords, setLastKnownCoords]);

  const liveMatch = useMemo(() => {
    if (!selectedRouteOption) return null;
    return matchLiveJourneyProgress({
      option: selectedRouteOption,
      userCoords: lastKnownCoords ? { lat: lastKnownCoords.lat, lng: lastKnownCoords.lng } : null,
      manualStationId: userConfirmedStationId,
    });
  }, [selectedRouteOption, lastKnownCoords, userConfirmedStationId]);

  // Auto-open shortest-path indoor map when current position approaches an interchange
  useEffect(() => {
    if (!selectedRouteOption || !liveMatch) return;
    if (!liveMatch.isApproachingInterchange || !liveMatch.upcomingInterchange) return;
    const ic = liveMatch.upcomingInterchange;
    if (promptedInterchangeKeys.includes(ic.key)) return;
    markInterchangePrompted(ic.key);
    openInterchangeGuide({
      stationId: ic.stationId,
      stationName: ic.name,
      fromLineId: ic.lineId,
      fromLineName: ic.lineName,
      fromLineColorHex: ic.lineColorHex,
      toLineId: ic.transferToLineId,
      toLineName: ic.transferToLineName,
      toLineColorHex: ic.transferToLineColorHex,
      towards: ic.transferToTowards,
      walkMinutes: ic.transferWalkMinutes,
      gates: ic.gates,
      stepFree: selectedRouteOption.stepFreeVerified,
    });
  }, [
    selectedRouteOption,
    liveMatch,
    promptedInterchangeKeys,
    markInterchangePrompted,
    openInterchangeGuide,
  ]);

  const isSaved = selectedRouteOption
    ? savedRoutes.some((r) => r.routeId === selectedRouteOption.routeId)
    : false;

  const [mapCollapsed, setMapCollapsed] = useState(true);
  const [mapExpanded, setMapExpanded] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);

  const firstMetroWindow = selectedRouteOption?.legs.find(
    (leg) => leg.mode === 'metro',
  )?.operatingWindow;
  const routeServiceStatus = useMemo(
    () =>
      evaluateMetroServiceStatus({
        firstTrainTime: firstMetroWindow?.firstTrainTime ?? '06:00',
        lastTrainTime: firstMetroWindow?.lastTrainTime ?? '23:00',
      }),
    [firstMetroWindow?.firstTrainTime, firstMetroWindow?.lastTrainTime],
  );

  const firstMetroLeg = selectedRouteOption?.legs.find((l) => l.mode === 'metro') ?? null;
  const activeLineStyle = getLineBadgeStyle(
    firstMetroLeg?.lineId ?? null,
    firstMetroLeg?.lineName,
    firstMetroLeg?.lineColorHex,
  );

  const handleDetailsScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    if (y > 56 && !mapCollapsed) {
      setMapCollapsed(true);
    }
  };

  const revealRouteMap = async () => {
    if (mapCollapsed) {
      setMapCollapsed(false);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      const status = await expoPermissionAdapter.getForegroundLocationStatus();
      if (status === 'foreground_only' || status === 'precise_granted') {
        const pos = await expoPermissionAdapter.getCurrentCoords();
        if (pos) {
          setLastKnownCoords({
            lat: pos.lat,
            lng: pos.lng,
            speedMps: null,
            updatedAt: Date.now(),
          });
        }
      }
    } else {
      setMapExpanded((prev) => !prev);
    }
  };

  const handleShare = async () => {
    if (!selectedRouteOption) return;
    const first = selectedRouteOption.legs[0];
    const last = selectedRouteOption.legs[selectedRouteOption.legs.length - 1];
    await Share.share({
      message: `MetroAI route (${selectedRouteOption.provenance.confidence}): ${first?.fromStationName ?? ''} to ${last?.toStationName ?? ''} · est. ${selectedRouteOption.totalEstimatedMinutes} min, ${selectedRouteOption.interchangeCount} interchanges.`,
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
        style={[styles.safeArea, { paddingHorizontal: metrics.horizontalPadding }]}
        edges={['top', 'bottom', 'left', 'right']}
      >
        <View style={styles.headerRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={() => router.back()}
          >
            <GlassCard
              isInteractive
              blurTarget={backdropRef}
              style={styles.backOuter}
              contentStyle={styles.backInner}
            >
              <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
            </GlassCard>
          </Pressable>

          <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
            {t('routeDetailsTitle')}
          </Text>

          {selectedRouteOption ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Toggle live street map"
              onPress={() => void revealRouteMap()}
              style={[styles.mapHeaderBtn, { backgroundColor: colors.accent }]}
            >
              <Ionicons name="map" size={14} color="#FFFFFF" />
              <Text style={styles.mapHeaderBtnText}>
                {mapCollapsed ? 'Show Map' : mapExpanded ? 'Compact' : 'Expand'}
              </Text>
            </Pressable>
          ) : (
            <View style={{ width: layout.minTouchTarget }} />
          )}
        </View>

        {!selectedRouteOption ? (
          <GlassCard blurTarget={backdropRef} contentStyle={styles.emptyBox}>
            <StateView
              kind="empty"
              title="No route selected"
              message="Choose a route from Plan Your Journey to inspect stops, interchanges, and platform confidence."
              actionLabel="Go to Plan"
              onAction={() => router.replace('/(tabs)/plan')}
            />
          </GlassCard>
        ) : (
          <>
            {/* OLA / UBER / RAPIDO LIVE STREET-TILE ROUTE MAP */}
            <LiveTrackingMapCard
              mode="active"
              collapsed={mapCollapsed}
              expanded={mapExpanded}
              lineColor={activeLineStyle.stripe}
              lineLabel={activeLineStyle.label}
              stops={liveMatch?.timelineStops ?? []}
              currentStopIndex={liveMatch?.currentStopIndex ?? null}
              userCoords={
                lastKnownCoords ? { lat: lastKnownCoords.lat, lng: lastKnownCoords.lng } : null
              }
              nearbyStations={[]}
              speedLabel={`${selectedRouteOption.totalEstimatedMinutes} min route`}
              etaLabel={`~${selectedRouteOption.totalEstimatedMinutes} min`}
              distanceToStopMeters={liveMatch?.distanceToCurrentMeters ?? null}
              currentStopName={liveMatch?.currentStop?.name ?? null}
              nextStopName={liveMatch?.nextStop?.name ?? null}
              onToggleExpand={() => setMapExpanded((v) => !v)}
              onToggleCollapse={() => {
                setMapCollapsed((prev) => {
                  const next = !prev;
                  if (!next) {
                    scrollRef.current?.scrollTo({ y: 0, animated: true });
                  }
                  return next;
                });
              }}
              onPressGpsScan={() => void revealRouteMap()}
              onPressOpenInterchange={() => {
                const targetStop =
                  liveMatch?.upcomingInterchange ??
                  liveMatch?.currentStop ??
                  liveMatch?.timelineStops[0];
                if (!targetStop) return;
                openInterchangeGuide({
                  stationId: targetStop.stationId,
                  stationName: targetStop.name,
                  stationLocation: targetStop.location,
                  fromLineId: targetStop.lineId,
                  fromLineName: targetStop.lineName,
                  fromLineColorHex: targetStop.lineColorHex,
                  toLineId: targetStop.transferToLineId,
                  toLineName: targetStop.transferToLineName,
                  toLineColorHex: targetStop.transferToLineColorHex,
                  towards: targetStop.transferToTowards ?? targetStop.towards,
                  walkMinutes: targetStop.transferWalkMinutes || 2,
                  gates: targetStop.gates,
                  stepFree: selectedRouteOption.stepFreeVerified,
                });
              }}
            />

            <ScrollView
              ref={scrollRef}
              onScroll={handleDetailsScroll}
              scrollEventThrottle={16}
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.sheetDragHandleRow}>
                <View style={[styles.sheetDragHandle, { backgroundColor: colors.border }]} />
              </View>
              <View style={{ marginBottom: spacing.sm }}>
                <MetroOperatingStatusBanner
                  status={routeServiceStatus}
                  blurTarget={backdropRef}
                  compact
                />
              </View>

              <GlassCard blurTarget={backdropRef} contentStyle={styles.positionStatusCard}>
                <View style={styles.positionRow}>
                  <View style={styles.positionTextCol}>
                    <Text style={[typography.caption, { color: colors.textSecondary }]}>
                      LIVE STOP PROGRESS (COLORED = REACHED · GREY = AHEAD)
                    </Text>
                    <Text style={[styles.positionHeadline, { color: colors.textPrimary }]}>
                      {liveMatch?.currentStop
                        ? `Current: ${liveMatch.currentStop.name}`
                        : 'Tap any station below to set where you are'}
                    </Text>
                  </View>
                  {liveMatch?.upcomingInterchange || liveMatch?.currentStop ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        const targetStop = liveMatch.upcomingInterchange ?? liveMatch.currentStop;
                        if (!targetStop) return;
                        openInterchangeGuide({
                          stationId: targetStop.stationId,
                          stationName: targetStop.name,
                          stationLocation: targetStop.location,
                          fromLineId: targetStop.lineId,
                          fromLineName: targetStop.lineName,
                          fromLineColorHex: targetStop.lineColorHex,
                          toLineId: targetStop.transferToLineId,
                          toLineName: targetStop.transferToLineName,
                          toLineColorHex: targetStop.transferToLineColorHex,
                          towards: targetStop.transferToTowards ?? targetStop.towards,
                          walkMinutes: targetStop.transferWalkMinutes || 2,
                          gates: targetStop.gates,
                          stepFree: selectedRouteOption.stepFreeVerified,
                        });
                      }}
                      style={[styles.mapShortcutBtn, { backgroundColor: colors.accent }]}
                    >
                      <Ionicons name="map-outline" size={14} color="#FFFFFF" />
                      <Text style={styles.mapShortcutText}>2D Map · AR</Text>
                    </Pressable>
                  ) : null}
                </View>
              </GlassCard>

              <RouteTimelineView
                option={selectedRouteOption}
                blurTarget={backdropRef}
                currentStationId={liveMatch?.currentStop?.stationId ?? null}
                onSelectStation={(stId) => confirmStation(stId)}
                onOpenInterchangeGuide={(target) => openInterchangeGuide(target)}
              />
            </ScrollView>

            <View style={styles.footer}>
              <PrimaryPillButton
                label={t('routeStartJourney')}
                blurTarget={backdropRef}
                onPress={() => {
                  startJourney(selectedRouteOption);
                  router.replace('/(tabs)/journey');
                }}
              />

              <View style={styles.secondaryRow}>
                <Pressable
                  accessibilityRole="button"
                  style={styles.secondaryFlex}
                  onPress={() => toggleSavedRoute(selectedRouteOption)}
                >
                  <GlassCard
                    isInteractive
                    blurTarget={backdropRef}
                    style={styles.secondaryCardOuter}
                    contentStyle={styles.secondaryCardInner}
                  >
                    <Ionicons
                      name={isSaved ? 'bookmark' : 'bookmark-outline'}
                      size={18}
                      color={isSaved ? colors.accent : colors.textPrimary}
                    />
                    <Text
                      style={[
                        typography.body,
                        { color: isSaved ? colors.accent : colors.textPrimary, fontWeight: '600' },
                      ]}
                    >
                      {isSaved ? t('routeSavedRoute') : t('routeSaveRoute')}
                    </Text>
                  </GlassCard>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  style={styles.secondaryFlex}
                  onPress={() => void handleShare()}
                >
                  <GlassCard
                    isInteractive
                    blurTarget={backdropRef}
                    style={styles.secondaryCardOuter}
                    contentStyle={styles.secondaryCardInner}
                  >
                    <Ionicons name="share-social-outline" size={18} color={colors.textPrimary} />
                    <Text
                      style={[typography.body, { color: colors.textPrimary, fontWeight: '600' }]}
                    >
                      {t('routeShareRoute')}
                    </Text>
                  </GlassCard>
                </Pressable>
              </View>
            </View>
          </>
        )}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backOuter: {
    borderRadius: radii.pill,
  },
  backInner: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '800',
  },
  mapHeaderBtn: {
    minHeight: 36,
    borderRadius: radii.pill,
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  mapHeaderBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  sheetDragHandleRow: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  sheetDragHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: spacing.md,
  },
  footer: {
    gap: spacing.sm,
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  secondaryFlex: {
    flex: 1,
  },
  secondaryCardOuter: {
    borderRadius: radii.pill,
  },
  secondaryCardInner: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  emptyBox: {
    padding: spacing.md,
  },
  positionStatusCard: {
    padding: spacing.sm + 4,
    marginBottom: spacing.sm + 2,
  },
  positionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  positionTextCol: {
    flex: 1,
    gap: 2,
  },
  positionHeadline: {
    fontSize: 14,
    fontWeight: '800',
  },
  mapShortcutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  mapShortcutText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
});
