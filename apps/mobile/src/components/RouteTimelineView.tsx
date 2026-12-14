import { Ionicons } from '@expo/vector-icons';
import type { JourneyLegDto, JourneyOptionDto } from '@metroai/contracts';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import trainHeroImage from '../../assets/images/onboarding-train-hero.jpg';
import {
  computeRouteStopStatuses,
  getLineBadgeStyle,
  getRouteTotalStops,
  resolveLegPlatformDisplay,
} from '../features/journey/route-helpers';
import { useCityDirectory } from '../features/stations/useCityStations';
import { useSessionStore } from '../state/session-store';
import { useThemeColors } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { CoachCrowdStrip } from './CoachCrowdStrip';
import { GlassCard, type BlurTargetRef } from './GlassCard';
import type { InterchangeGuideTarget } from './InterchangeArModal';
import { ProvenanceBadge } from './ProvenanceBadge';
import { StationGatesCard } from './StationGatesCard';

function getOptionDistanceKm(option: JourneyOptionDto): number | null {
  let sum = 0;
  let hasAny = false;
  for (const leg of option.legs) {
    if (leg.mode === 'metro' && typeof leg.distanceKm === 'number' && leg.distanceKm > 0) {
      sum += leg.distanceKm;
      hasAny = true;
    }
  }
  return hasAny ? Math.round(sum * 10) / 10 : null;
}

function LiveTrainRailSegment({
  color,
  nextReached,
  animateTrain,
}: {
  readonly color: string;
  readonly nextReached: boolean;
  readonly animateTrain: boolean;
}) {
  const reducedMotion = useReducedMotion();
  const travelProgress = useSharedValue(0);

  useEffect(() => {
    if (!animateTrain || reducedMotion) {
      travelProgress.value = 0.4;
      return;
    }
    travelProgress.value = 0;
    travelProgress.value = withRepeat(
      withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.ease) }),
      -1,
      false,
    );
  }, [animateTrain, reducedMotion, travelProgress]);

  const trainAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: travelProgress.value * 14 }],
    opacity: animateTrain ? 1 : 0,
  }));

  return (
    <View style={styles.liveRailHost}>
      <View
        style={[
          styles.railSegment,
          { backgroundColor: nextReached || animateTrain ? color : '#CBD5E1' },
        ]}
      />
      {animateTrain ? (
        <Animated.View
          style={[styles.movingTrainDot, { backgroundColor: color }, trainAnimStyle]}
          pointerEvents="none"
        >
          <Ionicons name="subway" size={10} color="#FFFFFF" />
        </Animated.View>
      ) : null}
    </View>
  );
}

export function RouteTimelineView({
  option,
  blurTarget,
  currentStationId,
  hideSummaryCard = false,
  hideCoachStrips = false,
  onSelectStation,
  onOpenInterchangeGuide,
}: {
  readonly option: JourneyOptionDto;
  readonly blurTarget?: BlurTargetRef;
  readonly currentStationId?: string | null;
  readonly hideSummaryCard?: boolean;
  readonly hideCoachStrips?: boolean;
  readonly onSelectStation?: (stationId: string) => void;
  readonly onOpenInterchangeGuide?: (target: InterchangeGuideTarget) => void;
}) {
  const colors = useThemeColors();
  const cityCode = useSessionStore((s) => s.selectedCityCode);
  const directoryQuery = useCityDirectory(cityCode, true);
  const totalStops = getRouteTotalStops(option);
  const totalDistanceKm = getOptionDistanceKm(option);
  const firstMetroLeg = option.legs.find((l) => l.mode === 'metro');
  const firstTrain = firstMetroLeg?.operatingWindow?.firstTrainTime ?? null;
  const lastTrain =
    option.legs
      .map((l) => l.operatingWindow?.lastTrainTime)
      .filter((t): t is string => Boolean(t))[0] ?? null;

  const [expandedLegs, setExpandedLegs] = useState<Readonly<Record<string, boolean>>>({});

  const toggleLegExpand = (legId: string) => {
    setExpandedLegs((prev) => ({ ...prev, [legId]: !(prev[legId] ?? true) }));
  };

  const firstStopGates = option.legs[0]?.stops?.[0]?.gates ?? [];
  const lastLeg = option.legs[option.legs.length - 1];
  const lastStopGates =
    lastLeg?.stops && lastLeg.stops.length > 0
      ? (lastLeg.stops[lastLeg.stops.length - 1]?.gates ?? [])
      : [];
  const progress = computeRouteStopStatuses(option, currentStationId);
  const UNREACHED_GREY_STROKE = '#94A3B8';
  const UNREACHED_GREY_RAIL = '#CBD5E1';
  const UNREACHED_GREY_TEXT = '#64748B';

  return (
    <View style={styles.container}>
      {!hideSummaryCard ? (
        <GlassCard {...(blurTarget ? { blurTarget } : {})} contentStyle={styles.summaryInner}>
          <View style={styles.summaryRightArt} pointerEvents="none">
            <Image source={trainHeroImage} resizeMode="cover" style={styles.summaryImage} />
            <LinearGradient
              colors={[colors.surface, 'rgba(255,255,255,0.12)']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
          </View>

          <View style={styles.summaryContent}>
            <Text style={[styles.summaryDuration, { color: colors.textPrimary }]}>
              {option.totalEstimatedMinutes} min
            </Text>
            <Text style={[typography.body, { color: colors.textSecondary }]}>
              {option.interchangeCount}{' '}
              {option.interchangeCount === 1 ? 'Interchange' : 'Interchanges'} · {totalStops}{' '}
              {totalStops === 1 ? 'Stop' : 'Stops'}
              {totalDistanceKm !== null ? ` · ${totalDistanceKm} km est.` : ''}
            </Text>

            <View style={styles.lineBreakdownRow}>
              {option.legs
                .filter((l) => l.mode === 'metro')
                .map((leg) => {
                  const st = getLineBadgeStyle(leg.lineId, leg.lineName, leg.lineColorHex);
                  return (
                    <View key={leg.legId} style={[styles.lineMiniPill, { backgroundColor: st.bg }]}>
                      <View style={[styles.lineMiniDot, { backgroundColor: st.stripe }]} />
                      <Text style={[styles.lineMiniText, { color: st.text }]}>
                        {leg.stopCount} {st.label.replace(/\s+Line$/i, '')}
                      </Text>
                    </View>
                  );
                })}
            </View>

            <View style={styles.badgeRow}>
              <ProvenanceBadge provenance={option.provenance} />
              {firstTrain || lastTrain ? (
                <View
                  style={[
                    styles.scheduleChip,
                    { borderColor: colors.border, backgroundColor: colors.chipSurface },
                  ]}
                >
                  <Ionicons name="time-outline" size={12} color={colors.textSecondary} />
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>
                    {firstTrain ? `First ${firstTrain}` : ''}
                    {firstTrain && lastTrain ? ' · ' : ''}
                    {lastTrain ? `Closes ${lastTrain}` : ''}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </GlassCard>
      ) : null}

      {option.legs.map((leg: JourneyLegDto, index: number) => {
        const lineStyle = getLineBadgeStyle(leg.lineId, leg.lineName, leg.lineColorHex);

        if (leg.mode === 'interchange_walk') {
          const prevMetro = option.legs[index - 1];
          const nextMetro = option.legs[index + 1];
          const nextStyle = getLineBadgeStyle(
            nextMetro?.lineId ?? null,
            nextMetro?.lineName,
            nextMetro?.lineColorHex,
          );
          const transferGates = leg.stops?.[0]?.gates ?? [];
          const transferStatus = progress.getStopStatus(index, leg.fromStationId);
          const transferReached = transferStatus !== 'upcoming';
          const prevPf = resolveLegPlatformDisplay(prevMetro, directoryQuery.data);
          const nextPf = resolveLegPlatformDisplay(nextMetro, directoryQuery.data);

          return (
            <GlassCard
              key={leg.legId}
              {...(blurTarget ? { blurTarget } : {})}
              contentStyle={{
                ...styles.interchangeCard,
                ...(!transferReached ? styles.interchangeCardUpcoming : undefined),
              }}
            >
              <View style={styles.interchangeBanner}>
                <Ionicons
                  name="swap-horizontal"
                  size={16}
                  color={transferReached ? '#B45309' : UNREACHED_GREY_TEXT}
                />
                <Text
                  style={[
                    styles.interchangeTitle,
                    !transferReached ? { color: UNREACHED_GREY_TEXT } : undefined,
                  ]}
                >
                  Change to
                </Text>
                <View
                  style={[
                    styles.nextDot,
                    { backgroundColor: transferReached ? nextStyle.stripe : UNREACHED_GREY_STROKE },
                  ]}
                />
                <Text
                  style={[
                    styles.interchangeTitle,
                    { color: transferReached ? nextStyle.text : UNREACHED_GREY_TEXT },
                  ]}
                >
                  {nextStyle.label}
                </Text>
              </View>

              <View style={styles.interchangeMetaGrid}>
                <Text
                  style={[typography.caption, { color: colors.textPrimary, fontWeight: '700' }]}
                >
                  {prevPf.shortLabel} → {nextPf.shortLabel} · Walk ~{leg.estimatedMinutes} min
                </Text>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  Platform transfer at {leg.fromStationName} · Follow colored floor tape & signs.
                </Text>
              </View>

              {onOpenInterchangeGuide ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    onOpenInterchangeGuide({
                      stationId: leg.fromStationId,
                      stationName: leg.fromStationName,
                      stationLocation: leg.stops?.[0]?.location ?? null,
                      fromLineId: prevMetro?.lineId ?? null,
                      fromLineName: prevMetro?.lineName ?? null,
                      fromLineColorHex: prevMetro?.lineColorHex ?? null,
                      fromPlatformLabel: prevPf.shortLabel,
                      toLineId: nextMetro?.lineId ?? null,
                      toLineName: nextMetro?.lineName ?? null,
                      toLineColorHex: nextMetro?.lineColorHex ?? null,
                      toPlatformLabel: nextPf.shortLabel,
                      towards: nextMetro?.towards ?? nextMetro?.toStationName ?? null,
                      walkMinutes: leg.estimatedMinutes,
                      gates: transferGates,
                      stepFree: option.stepFreeVerified,
                    })
                  }
                  style={[
                    styles.arGuideBtn,
                    {
                      borderColor: transferReached ? nextStyle.stripe : UNREACHED_GREY_STROKE,
                      backgroundColor: colors.surface,
                    },
                  ]}
                >
                  <Ionicons
                    name="map-outline"
                    size={16}
                    color={transferReached ? nextStyle.stripe : UNREACHED_GREY_TEXT}
                  />
                  <Text
                    style={[
                      styles.arGuideBtnText,
                      { color: transferReached ? nextStyle.text : UNREACHED_GREY_TEXT },
                    ]}
                  >
                    Shortest-Path Map · AR · Voice Guide
                  </Text>
                </Pressable>
              ) : null}
            </GlassCard>
          );
        }

        const isExpanded = expandedLegs[leg.legId] ?? true;
        const stops = leg.stops ?? [];
        const legBannerStatus = progress.getLegBannerStatus(index);
        const legBannerActive = legBannerStatus !== 'upcoming';
        const legPlatform = resolveLegPlatformDisplay(leg, directoryQuery.data);

        return (
          <GlassCard
            key={leg.legId}
            {...(blurTarget ? { blurTarget } : {})}
            contentStyle={styles.legCardInner}
          >
            <View style={styles.legHeaderRow}>
              <View
                style={[
                  styles.lineBannerBox,
                  { borderColor: legBannerActive ? lineStyle.stripe : UNREACHED_GREY_RAIL },
                ]}
              >
                <View
                  style={[
                    styles.lineBannerPill,
                    { backgroundColor: legBannerActive ? lineStyle.stripe : UNREACHED_GREY_STROKE },
                  ]}
                >
                  <Text style={styles.lineBannerPillText}>{lineStyle.label.toUpperCase()}</Text>
                </View>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>TOWARDS</Text>
                <Text style={[styles.towardsName, { color: colors.textPrimary }]} numberOfLines={2}>
                  {leg.towards ?? leg.toStationName}
                </Text>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  {leg.stopCount} {leg.stopCount === 1 ? 'stop' : 'stops'} · {leg.estimatedMinutes}{' '}
                  min
                  {leg.distanceKm ? ` · ${leg.distanceKm} km` : ''}
                </Text>
                <Text style={[typography.caption, { color: colors.accent, fontWeight: '800' }]}>
                  Board {legPlatform.label}
                </Text>
              </View>

              <View style={styles.stopsCol}>
                {stops.length > 0 ? (
                  stops.map((stop, sIdx) => {
                    const isFirst = sIdx === 0;
                    const isLast = sIdx === stops.length - 1;
                    const stopStatus = progress.getStopStatus(index, stop.stationId);
                    const isCurrent = stopStatus === 'current';
                    const isReachedOrCurrent = stopStatus !== 'upcoming';
                    const nextStopInLeg = stops[sIdx + 1];
                    const nextReachedOrCurrent = nextStopInLeg
                      ? progress.getStopStatus(index, nextStopInLeg.stationId) !== 'upcoming'
                      : false;
                    const lastStopInLeg = stops[stops.length - 1];
                    const lastStopReached = lastStopInLeg
                      ? progress.getStopStatus(index, lastStopInLeg.stationId) !== 'upcoming'
                      : false;
                    const isIntermediate = !isFirst && !isLast;
                    if (isIntermediate && !isExpanded) {
                      if (sIdx === 1) {
                        return (
                          <Pressable
                            key="collapsed-toggle"
                            accessibilityRole="button"
                            onPress={() => toggleLegExpand(leg.legId)}
                            style={styles.expandStopsRow}
                          >
                            <View style={styles.railColSmall}>
                              <View
                                style={[
                                  styles.railSegment,
                                  {
                                    backgroundColor: lastStopReached
                                      ? lineStyle.stripe
                                      : UNREACHED_GREY_RAIL,
                                  },
                                ]}
                              />
                            </View>
                            <Text style={[typography.caption, { color: colors.accent }]}>
                              Show {stops.length - 2} intermediate stops ({leg.estimatedMinutes}{' '}
                              min)
                            </Text>
                          </Pressable>
                        );
                      }
                      return null;
                    }

                    return (
                      <Pressable
                        key={`${leg.legId}:${stop.stationId}:${sIdx}`}
                        accessibilityRole={onSelectStation ? 'button' : 'text'}
                        onPress={
                          onSelectStation ? () => onSelectStation(stop.stationId) : undefined
                        }
                        style={styles.stopTimelineRow}
                      >
                        <View style={styles.railColSmall}>
                          <View
                            style={[
                              isCurrent ? styles.activeStopNode : styles.stopNodeCircle,
                              {
                                borderColor: isReachedOrCurrent
                                  ? lineStyle.stripe
                                  : UNREACHED_GREY_STROKE,
                                backgroundColor: isReachedOrCurrent ? lineStyle.stripe : '#F1F5F9',
                              },
                            ]}
                          >
                            {isCurrent ? <View style={styles.activeStopInnerDot} /> : null}
                          </View>
                          {!isLast ? (
                            <LiveTrainRailSegment
                              color={lineStyle.stripe}
                              nextReached={nextReachedOrCurrent}
                              animateTrain={isCurrent}
                            />
                          ) : null}
                        </View>

                        <View style={styles.stopTextCol}>
                          <View style={styles.stopTitleRow}>
                            <Text
                              style={[
                                isFirst || isLast || isCurrent
                                  ? styles.stopTitleStrong
                                  : styles.stopTitleNormal,
                                {
                                  color: isCurrent
                                    ? lineStyle.text
                                    : isReachedOrCurrent
                                      ? colors.textPrimary
                                      : UNREACHED_GREY_TEXT,
                                  flexShrink: 1,
                                },
                              ]}
                            >
                              {stop.name}
                            </Text>
                            {isCurrent ? (
                              <View
                                style={[styles.youHereBadge, { backgroundColor: lineStyle.stripe }]}
                              >
                                <Text style={styles.youHereBadgeText}>YOU</Text>
                              </View>
                            ) : null}
                          </View>
                          <Text
                            style={[
                              typography.caption,
                              {
                                color: isReachedOrCurrent
                                  ? colors.textSecondary
                                  : UNREACHED_GREY_TEXT,
                              },
                            ]}
                          >
                            {isFirst
                              ? `Board here · ${legPlatform.shortLabel}`
                              : isLast
                                ? `~${Math.round(stop.cumulativeMinutes)} min`
                                : `+${Math.round(stop.cumulativeMinutes)} min · ~${stop.estimatedDwellSeconds}s stop`}
                            {isCurrent ? ' · Current' : !isReachedOrCurrent ? ' · Upcoming' : ''}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })
                ) : (
                  <View style={styles.stopTimelineRow}>
                    <View style={styles.railColSmall}>
                      <View
                        style={[
                          styles.stopNodeCircle,
                          { borderColor: lineStyle.stripe, backgroundColor: '#FFFFFF' },
                        ]}
                      />
                    </View>
                    <View style={styles.stopTextCol}>
                      <Text style={[styles.stopTitleStrong, { color: colors.textPrimary }]}>
                        {leg.fromStationName} → {leg.toStationName}
                      </Text>
                    </View>
                  </View>
                )}

                {stops.length > 3 && isExpanded ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => toggleLegExpand(leg.legId)}
                    style={styles.collapseBtn}
                  >
                    <Text style={[typography.caption, { color: colors.accent }]}>
                      Hide intermediate stops
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>

            {!hideCoachStrips && leg.coachGuidance ? (
              <CoachCrowdStrip guidance={leg.coachGuidance} />
            ) : null}
          </GlassCard>
        );
      })}

      {firstMetroLeg ? (
        <StationGatesCard stationName={firstMetroLeg.fromStationName} gates={firstStopGates} />
      ) : null}
      {lastLeg && lastLeg.toStationName !== firstMetroLeg?.fromStationName ? (
        <StationGatesCard stationName={lastLeg.toStationName} gates={lastStopGates} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  summaryInner: {
    padding: spacing.md,
    position: 'relative',
    overflow: 'hidden',
    minHeight: 112,
    justifyContent: 'center',
  },
  summaryRightArt: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: '45%',
    opacity: 0.42,
  },
  summaryImage: {
    width: '100%',
    height: '100%',
  },
  summaryContent: {
    gap: 5,
  },
  summaryDuration: {
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  lineBreakdownRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  lineMiniPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  lineMiniDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  lineMiniText: {
    fontSize: 11,
    fontWeight: '700',
  },
  badgeRow: {
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  scheduleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
    borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.75)',
  },
  interchangeCard: {
    padding: spacing.md,
    gap: 8,
    backgroundColor: 'rgba(254, 243, 199, 0.72)',
  },
  interchangeCardUpcoming: {
    backgroundColor: 'rgba(241, 245, 249, 0.85)',
  },
  stopTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  youHereBadge: {
    borderRadius: radii.pill,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  youHereBadgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  interchangeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  interchangeTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#92400E',
  },
  nextDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  interchangeMetaGrid: {
    gap: 2,
  },
  arGuideBtn: {
    marginTop: 2,
    borderWidth: 1.4,
    borderRadius: radii.md,
    backgroundColor: 'rgba(255,255,255,0.88)',
    paddingVertical: 9,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  arGuideBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  legCardInner: {
    padding: spacing.md,
    gap: spacing.sm + 2,
  },
  legHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  lineBannerBox: {
    width: 120,
    borderLeftWidth: 3,
    paddingLeft: spacing.sm,
    gap: 4,
  },
  lineBannerPill: {
    alignSelf: 'flex-start',
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  lineBannerPillText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  towardsName: {
    fontSize: 13.5,
    fontWeight: '800',
    lineHeight: 18,
  },
  stopsCol: {
    flex: 1,
    gap: 0,
  },
  stopTimelineRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: spacing.sm,
    minHeight: 36,
  },
  railColSmall: {
    width: 18,
    alignItems: 'center',
  },
  stopNodeCircle: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2.5,
    marginTop: 4,
  },
  activeStopNode: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    marginTop: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeStopInnerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
  },
  railSegment: {
    width: 3,
    flex: 1,
    minHeight: 16,
    marginVertical: 2,
  },
  liveRailHost: {
    flex: 1,
    alignItems: 'center',
    position: 'relative',
    minHeight: 24,
  },
  movingTrainDot: {
    position: 'absolute',
    top: 2,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  stopTextCol: {
    flex: 1,
    paddingBottom: 8,
  },
  stopTitleStrong: {
    fontSize: 14,
    fontWeight: '700',
  },
  stopTitleNormal: {
    fontSize: 13,
    fontWeight: '500',
  },
  expandStopsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 30,
  },
  collapseBtn: {
    marginTop: 4,
    marginLeft: 26,
  },
});
