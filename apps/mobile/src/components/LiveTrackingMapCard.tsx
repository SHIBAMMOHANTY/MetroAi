import { Ionicons } from '@expo/vector-icons';
import type { NearbyStationResultDto } from '@metroai/contracts';
import type { GeoPoint } from '@metroai/domain';
import React, { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient as SvgLinearGradient,
  Polyline,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import {
  formatDistanceCompact,
  projectGeoPointsToViewport,
  type ProjectedMapPoint,
  type TrackedRouteStop,
} from '../features/journey/route-helpers';
import { useThemeColors } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';

const SVG_WIDTH = 340;
const SVG_HEIGHT = 216;

export function LiveTrackingMapCard({
  mode,
  collapsed,
  expanded,
  lineColor,
  lineLabel,
  stops,
  currentStopIndex,
  userCoords,
  nearbyStations,
  speedLabel,
  etaLabel,
  distanceToStopMeters,
  currentStopName,
  nextStopName,
  onToggleExpand,
  onToggleCollapse,
  onPressGpsScan,
  onPressOpenInterchange,
}: {
  readonly mode: 'radar' | 'active';
  readonly collapsed: boolean;
  readonly expanded: boolean;
  readonly lineColor: string;
  readonly lineLabel: string;
  readonly stops: readonly TrackedRouteStop[];
  readonly currentStopIndex: number | null;
  readonly userCoords: GeoPoint | null;
  readonly nearbyStations: readonly NearbyStationResultDto[];
  readonly speedLabel: string;
  readonly etaLabel: string;
  readonly distanceToStopMeters: number | null;
  readonly currentStopName: string | null;
  readonly nextStopName: string | null;
  readonly onToggleExpand: () => void;
  readonly onToggleCollapse: () => void;
  readonly onPressGpsScan: () => void;
  readonly onPressOpenInterchange?: () => void;
}) {
  const colors = useThemeColors();
  const reducedMotion = useReducedMotion();
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) {
      pulse.value = 0.5;
      return;
    }
    pulse.value = 0;
    pulse.value = withRepeat(
      withTiming(1, { duration: 1500, easing: Easing.out(Easing.ease) }),
      -1,
      false,
    );
  }, [pulse, reducedMotion]);

  const beaconStyle = useAnimatedStyle(() => ({
    opacity: 0.75 - pulse.value * 0.65,
    transform: [{ scale: 0.9 + pulse.value * 0.8 }],
  }));

  const projection = useMemo(() => {
    if (mode === 'active' && stops.length > 0) {
      const allGeo: (GeoPoint | null)[] = [userCoords, ...stops.map((s) => s.location)];
      const projected = projectGeoPointsToViewport(allGeo);
      const userPt = projected[0] ?? null;
      const stopPts = stops.map((stop, idx) => ({
        stop,
        point: projected[idx + 1] ?? {
          x: Math.round(32 + (idx / Math.max(1, stops.length - 1)) * (SVG_WIDTH - 64)),
          y: idx % 2 === 0 ? 116 : 96,
        },
      }));
      return {
        userPt,
        stopPts,
        nearbyPts: [] as { item: NearbyStationResultDto; point: ProjectedMapPoint }[],
      };
    }

    const visibleNearby = nearbyStations.slice(0, 5);
    const allGeo: (GeoPoint | null)[] = [
      userCoords,
      ...visibleNearby.map((n) => n.station.location),
    ];
    const projected = projectGeoPointsToViewport(allGeo);
    const userPt = projected[0] ?? { x: SVG_WIDTH / 2, y: SVG_HEIGHT / 2 };
    const nearbyPts = visibleNearby.map((item, idx) => ({
      item,
      point: projected[idx + 1] ?? {
        x: Math.round(70 + idx * 52),
        y: Math.round(idx % 2 === 0 ? 72 : 148),
      },
    }));
    return {
      userPt,
      stopPts: [] as { stop: TrackedRouteStop; point: ProjectedMapPoint }[],
      nearbyPts,
    };
  }, [mode, stops, userCoords, nearbyStations]);

  const resolvedIdx = currentStopIndex ?? 0;
  const completedPolyline = projection.stopPts
    .slice(0, Math.min(projection.stopPts.length, resolvedIdx + 1))
    .map((p) => `${p.point.x},${p.point.y}`)
    .join(' ');
  const remainingPolyline = projection.stopPts
    .slice(Math.max(0, resolvedIdx))
    .map((p) => `${p.point.x},${p.point.y}`)
    .join(' ');
  const activeTrainPoint =
    projection.stopPts[Math.min(resolvedIdx, Math.max(0, projection.stopPts.length - 1))]?.point ??
    null;

  if (collapsed) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onToggleCollapse}
        style={[
          styles.collapsedDock,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <View style={[styles.dockPulseDot, { backgroundColor: '#2563EB' }]} />
        <View style={styles.dockBody}>
          <Text numberOfLines={1} style={[styles.dockTitle, { color: colors.textPrimary }]}>
            {mode === 'active'
              ? `${currentStopName ?? 'Route'} → ${nextStopName ?? 'Destination'}`
              : nearbyStations[0]
                ? `GPS: ${nearbyStations[0].station.name} (${formatDistanceCompact(nearbyStations[0].distanceMeters)})`
                : 'Live GPS Map'}
          </Text>
          <Text numberOfLines={1} style={[typography.caption, { color: colors.textSecondary }]}>
            {userCoords
              ? `${userCoords.lat.toFixed(4)}, ${userCoords.lng.toFixed(4)} · ${etaLabel}`
              : 'Tap to show live Zomato-style GPS map'}
          </Text>
        </View>
        <View style={[styles.dockExpandPill, { backgroundColor: colors.accentSoft }]}>
          <Ionicons name="map-outline" size={13} color={colors.accent} />
          <Text style={[styles.dockExpandText, { color: colors.accent }]}>Map</Text>
        </View>
      </Pressable>
    );
  }

  const mapHeight = expanded ? 286 : 210;

  return (
    <View style={[styles.mapCardShell, { borderColor: colors.border }]}>
      {/* TOP FLOATING ZOMATO / SWIGGY LIVE TRACKER PILLS */}
      <View style={styles.topFloatingRow} pointerEvents="box-none">
        <View style={styles.liveEtaBadge}>
          <Animated.View style={[styles.etaPulseRing, beaconStyle]} />
          <View style={styles.etaLiveDot} />
          <Text numberOfLines={1} style={styles.liveEtaText}>
            {mode === 'active'
              ? `${etaLabel} · ${speedLabel}`
              : nearbyStations[0]
                ? `Nearest ${formatDistanceCompact(nearbyStations[0].distanceMeters)}`
                : 'Live GPS Radar'}
          </Text>
        </View>

        <View style={styles.topRightBtns}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh current GPS position"
            onPress={onPressGpsScan}
            style={styles.floatingIconBtn}
          >
            <Ionicons name="locate" size={15} color="#FFFFFF" />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={expanded ? 'Compact map' : 'Expand map'}
            onPress={onToggleExpand}
            style={styles.floatingIconBtn}
          >
            <Ionicons
              name={expanded ? 'contract-outline' : 'expand-outline'}
              size={15}
              color="#FFFFFF"
            />
          </Pressable>
        </View>
      </View>

      <Svg width="100%" height={mapHeight} viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}>
        <Defs>
          <SvgLinearGradient id="zomatoMapBg" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#0D1B36" />
            <Stop offset="1" stopColor="#16284C" />
          </SvgLinearGradient>
        </Defs>

        <Rect x="0" y="0" width={SVG_WIDTH} height={SVG_HEIGHT} fill="url(#zomatoMapBg)" />

        {/* Subtle Urban Road & Block Grid */}
        {[44, 88, 132, 176].map((gy) => (
          <Line
            key={`road-y-${gy}`}
            x1="0"
            y1={gy}
            x2={SVG_WIDTH}
            y2={gy}
            stroke="rgba(148,163,184,0.11)"
            strokeWidth={gy === 88 ? '5' : '1.5'}
          />
        ))}
        {[68, 136, 204, 272].map((gx) => (
          <Line
            key={`road-x-${gx}`}
            x1={gx}
            y1="0"
            x2={gx}
            y2={SVG_HEIGHT}
            stroke="rgba(148,163,184,0.1)"
            strokeWidth={gx === 204 ? '4' : '1.5'}
          />
        ))}
        <Line
          x1="0"
          y1="196"
          x2={SVG_WIDTH}
          y2="28"
          stroke="rgba(56,189,248,0.08)"
          strokeWidth="12"
        />

        {mode === 'radar' ? (
          <>
            {projection.userPt ? (
              <>
                <Circle
                  cx={projection.userPt.x}
                  cy={projection.userPt.y}
                  r="76"
                  fill="none"
                  stroke="rgba(59,130,246,0.22)"
                  strokeDasharray="4,4"
                  strokeWidth="1.2"
                />
                <Circle
                  cx={projection.userPt.x}
                  cy={projection.userPt.y}
                  r="42"
                  fill="none"
                  stroke="rgba(59,130,246,0.32)"
                  strokeWidth="1.2"
                />
              </>
            ) : null}

            {projection.nearbyPts.map(({ item, point }, idx) => (
              <G key={item.station.stationId}>
                {projection.userPt ? (
                  <Line
                    x1={projection.userPt.x}
                    y1={projection.userPt.y}
                    x2={point.x}
                    y2={point.y}
                    stroke={idx === 0 ? '#22C55E' : 'rgba(148,163,184,0.38)'}
                    strokeWidth={idx === 0 ? '2.5' : '1.3'}
                    strokeDasharray="4,4"
                  />
                ) : null}
                <Circle
                  cx={point.x}
                  cy={point.y}
                  r={idx === 0 ? '8' : '6'}
                  fill={idx === 0 ? '#16A34A' : '#3B82F6'}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <SvgText
                  x={point.x}
                  y={point.y < 36 ? point.y + 18 : point.y - 12}
                  fontSize="9"
                  fontWeight="700"
                  fill="#F8FAFC"
                  textAnchor="middle"
                >
                  {item.station.name.slice(0, 15)}
                </SvgText>
              </G>
            ))}
          </>
        ) : (
          <>
            {/* Remaining Metro Path */}
            {remainingPolyline ? (
              <Polyline
                points={remainingPolyline}
                fill="none"
                stroke="rgba(148,163,184,0.5)"
                strokeWidth="4.5"
                strokeDasharray="6,5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null}

            {/* Reached / Completed Metro Path */}
            {completedPolyline ? (
              <Polyline
                points={completedPolyline}
                fill="none"
                stroke={lineColor}
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null}

            {/* Station Dots & Key Labels */}
            {projection.stopPts.map(({ stop, point }, idx) => {
              const isReached = idx < resolvedIdx;
              const isCurrent = idx === resolvedIdx;
              const isDest = idx === projection.stopPts.length - 1;
              const showLabel = idx === 0 || isCurrent || stop.isInterchangeHere || isDest;

              return (
                <G key={stop.key}>
                  <Circle
                    cx={point.x}
                    cy={point.y}
                    r={stop.isInterchangeHere || isDest || isCurrent ? '6.5' : '3.8'}
                    fill={
                      isDest
                        ? '#EF4444'
                        : stop.isInterchangeHere
                          ? '#F59E0B'
                          : isReached || isCurrent
                            ? lineColor
                            : '#475569'
                    }
                    stroke="#FFFFFF"
                    strokeWidth={stop.isInterchangeHere || isDest || isCurrent ? '2' : '1.2'}
                  />
                  {showLabel ? (
                    <SvgText
                      x={point.x}
                      y={point.y < 36 ? point.y + 16 : point.y - 11}
                      fontSize="8.5"
                      fontWeight={isCurrent || stop.isInterchangeHere ? '800' : '600'}
                      fill={stop.isInterchangeHere ? '#FDE68A' : isDest ? '#FCA5A5' : '#F8FAFC'}
                      textAnchor="middle"
                    >
                      {stop.name.slice(0, 14)}
                    </SvgText>
                  ) : null}
                </G>
              );
            })}

            {/* Live Metro Train Indicator */}
            {activeTrainPoint ? (
              <G>
                <Circle
                  cx={activeTrainPoint.x}
                  cy={activeTrainPoint.y}
                  r="13"
                  fill={lineColor}
                  fillOpacity={0.32}
                />
                <Rect
                  x={activeTrainPoint.x - 10}
                  y={activeTrainPoint.y - 10}
                  width="20"
                  height="20"
                  rx="10"
                  fill={lineColor}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <SvgText
                  x={activeTrainPoint.x}
                  y={activeTrainPoint.y + 3.5}
                  fontSize="9"
                  fontWeight="900"
                  fill="#FFFFFF"
                  textAnchor="middle"
                >
                  M
                </SvgText>
              </G>
            ) : null}
          </>
        )}

        {/* Pulsing Blue GPS "YOU" Beacon */}
        {projection.userPt ? (
          <G>
            <Circle
              cx={projection.userPt.x}
              cy={projection.userPt.y}
              r="14"
              fill="#3B82F6"
              fillOpacity={0.34}
            />
            <Circle
              cx={projection.userPt.x}
              cy={projection.userPt.y}
              r="6.5"
              fill="#2563EB"
              stroke="#FFFFFF"
              strokeWidth="2.5"
            />
            <SvgText
              x={projection.userPt.x}
              y={projection.userPt.y + 19}
              fontSize="8.5"
              fontWeight="800"
              fill="#93C5FD"
              textAnchor="middle"
            >
              YOU
            </SvgText>
          </G>
        ) : null}
      </Svg>

      {/* BOTTOM FLOATING ZOMATO / SWIGGY LIVE GPS TELEMETRY STRIP */}
      <View style={styles.bottomOverlayStrip}>
        <View style={styles.bottomTextCol}>
          <Text numberOfLines={1} style={styles.bottomHeadline}>
            {mode === 'active'
              ? `${currentStopName ?? 'Starting'} → ${nextStopName ?? 'Final Stop'}`
              : nearbyStations[0]
                ? `Nearest: ${nearbyStations[0].station.name}`
                : `Live ${lineLabel} Radar`}
          </Text>
          <Text numberOfLines={1} style={styles.bottomSub}>
            {userCoords
              ? `GPS ${userCoords.lat.toFixed(4)}, ${userCoords.lng.toFixed(4)}${
                  distanceToStopMeters !== null ? ` · ${distanceToStopMeters}m from stop` : ''
                }`
              : 'Tap GPS button to lock live coordinates'}
          </Text>
        </View>

        {mode === 'active' && onPressOpenInterchange ? (
          <Pressable
            accessibilityRole="button"
            onPress={onPressOpenInterchange}
            style={[styles.shortestPathChip, { backgroundColor: lineColor }]}
          >
            <Ionicons name="navigate" size={12} color="#FFFFFF" />
            <Text style={styles.shortestPathText}>Platform Map</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mapCardShell: {
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    backgroundColor: '#0D1B36',
    position: 'relative',
  },
  topFloatingRow: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    zIndex: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  liveEtaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15,23,42,0.88)',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.3)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  etaPulseRing: {
    position: 'absolute',
    left: 7,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#22C55E',
  },
  etaLiveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#22C55E',
  },
  liveEtaText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  topRightBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  floatingIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(15,23,42,0.88)',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomOverlayStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 10,
    backgroundColor: 'rgba(15,23,42,0.94)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(148,163,184,0.18)',
  },
  bottomTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  bottomHeadline: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  bottomSub: {
    color: '#93C5FD',
    fontSize: 11,
    fontWeight: '600',
  },
  shortestPathChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  shortestPathText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  collapsedDock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 9,
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  dockPulseDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  dockBody: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  dockTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  dockExpandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  dockExpandText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
});
