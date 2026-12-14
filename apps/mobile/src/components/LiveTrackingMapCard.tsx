import { Ionicons } from '@expo/vector-icons';
import type { NearbyStationResultDto } from '@metroai/contracts';
import type { GeoPoint } from '@metroai/domain';
import React, { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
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
  computeSlippyMapLayout,
  formatDistanceCompact,
  getLineBadgeStyle,
  projectGeoPointsToViewport,
  type ProjectedMapPoint,
  type TrackedRouteStop,
} from '../features/journey/route-helpers';
import { useIsDarkMode, useThemeColors } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';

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
  const isDark = useIsDarkMode();
  const reducedMotion = useReducedMotion();
  const pulse = useSharedValue(0);
  const [mapWidth, setMapWidth] = useState(348);
  const [followUserGps, setFollowUserGps] = useState(true);

  const mapHeight = expanded ? 304 : 220;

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
    transform: [{ scale: 0.9 + pulse.value * 0.85 }],
  }));

  const projection = useMemo(() => {
    if (mode === 'active' && stops.length > 0) {
      const allGeo: (GeoPoint | null)[] = [userCoords, ...stops.map((s) => s.location)];
      const slippy = computeSlippyMapLayout({
        points: allGeo,
        width: mapWidth,
        height: mapHeight,
        dark: isDark,
        centerOverride: followUserGps && userCoords ? userCoords : null,
        ...(followUserGps && userCoords ? { fixedZoom: 14 } : {}),
      });
      const fallbackPts = projectGeoPointsToViewport(allGeo, mapWidth, mapHeight);
      const userPt = slippy.points[0] ?? fallbackPts[0] ?? null;
      const stopPts = stops.map((stop, idx) => ({
        stop,
        point: slippy.points[idx + 1] ??
          fallbackPts[idx + 1] ?? {
            x: Math.round(32 + (idx / Math.max(1, stops.length - 1)) * (mapWidth - 64)),
            y: idx % 2 === 0 ? mapHeight * 0.54 : mapHeight * 0.44,
          },
      }));
      return {
        tiles: slippy.tiles,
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
    const slippy = computeSlippyMapLayout({
      points: allGeo,
      width: mapWidth,
      height: mapHeight,
      dark: isDark,
      centerOverride: followUserGps && userCoords ? userCoords : null,
      ...(followUserGps && userCoords ? { fixedZoom: 14 } : {}),
    });
    const fallbackPts = projectGeoPointsToViewport(allGeo, mapWidth, mapHeight);
    const userPt = slippy.points[0] ?? fallbackPts[0] ?? { x: mapWidth / 2, y: mapHeight / 2 };
    const nearbyPts = visibleNearby.map((item, idx) => ({
      item,
      point: slippy.points[idx + 1] ??
        fallbackPts[idx + 1] ?? {
          x: Math.round(64 + idx * 52),
          y: Math.round(idx % 2 === 0 ? 74 : 150),
        },
    }));
    return {
      tiles: slippy.tiles,
      userPt,
      stopPts: [] as { stop: TrackedRouteStop; point: ProjectedMapPoint }[],
      nearbyPts,
    };
  }, [mode, stops, userCoords, nearbyStations, mapWidth, mapHeight, isDark, followUserGps]);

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
        <View style={[styles.dockPulseDot, { backgroundColor: '#16A34A' }]} />
        <View style={styles.dockBody}>
          <Text numberOfLines={1} style={[styles.dockTitle, { color: colors.textPrimary }]}>
            {mode === 'active'
              ? `${currentStopName ?? 'Route'} → ${nextStopName ?? 'Destination'}`
              : nearbyStations[0]
                ? `GPS: ${nearbyStations[0].station.name} (${formatDistanceCompact(nearbyStations[0].distanceMeters)})`
                : 'Live Street GPS Map'}
          </Text>
          <Text numberOfLines={1} style={[typography.caption, { color: colors.textSecondary }]}>
            {userCoords
              ? `GPS ${userCoords.lat.toFixed(4)}, ${userCoords.lng.toFixed(4)} · ${etaLabel}`
              : 'Scroll to top or tap Show Map for Ola/Uber-style tracking'}
          </Text>
        </View>
        <View style={[styles.dockExpandPill, { backgroundColor: colors.accentSoft }]}>
          <Ionicons name="map" size={13} color={colors.accent} />
          <Text style={[styles.dockExpandText, { color: colors.accent }]}>Show Map</Text>
        </View>
      </Pressable>
    );
  }

  return (
    <View
      style={[
        styles.mapCardShell,
        {
          borderColor: colors.border,
          backgroundColor: isDark ? '#18181B' : '#F1F5F9',
        },
      ]}
    >
      {/* TOP FLOATING GOOGLE MAPS / OLA / UBER TRACKER PILLS */}
      <View style={styles.topFloatingRow} pointerEvents="box-none">
        <View
          style={[
            styles.liveEtaBadge,
            {
              backgroundColor: isDark ? 'rgba(24,24,27,0.92)' : 'rgba(255,255,255,0.95)',
              borderColor: colors.border,
            },
          ]}
        >
          <Animated.View style={[styles.etaPulseRing, beaconStyle]} />
          <View style={styles.etaLiveDot} />
          <Text numberOfLines={1} style={[styles.liveEtaText, { color: colors.textPrimary }]}>
            {mode === 'active'
              ? `${etaLabel}${speedLabel && speedLabel !== 'GPS tracking' ? ` · ${speedLabel}` : ''}`
              : nearbyStations[0]
                ? `Nearest ${formatDistanceCompact(nearbyStations[0].distanceMeters)}`
                : 'Live GPS Map'}
          </Text>
        </View>

        <View style={styles.topRightBtns}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={followUserGps ? 'Show full route overview' : 'Follow my live GPS'}
            onPress={() => {
              setFollowUserGps((prev) => !prev);
              onPressGpsScan();
            }}
            style={[
              styles.followModeBtn,
              {
                backgroundColor: followUserGps
                  ? '#16A34A'
                  : isDark
                    ? 'rgba(24,24,27,0.92)'
                    : 'rgba(255,255,255,0.95)',
                borderColor: followUserGps ? '#15803D' : colors.border,
              },
            ]}
          >
            <Ionicons
              name={followUserGps ? 'navigate' : 'locate'}
              size={13}
              color={followUserGps ? '#FFFFFF' : colors.textPrimary}
            />
            <Text
              style={[
                styles.followModeText,
                { color: followUserGps ? '#FFFFFF' : colors.textPrimary },
              ]}
            >
              {followUserGps ? 'My GPS' : 'Route'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={expanded ? 'Compact map' : 'Expand map'}
            onPress={onToggleExpand}
            style={[
              styles.floatingIconBtn,
              {
                backgroundColor: isDark ? 'rgba(24,24,27,0.92)' : 'rgba(255,255,255,0.95)',
                borderColor: colors.border,
              },
            ]}
          >
            <Ionicons
              name={expanded ? 'contract-outline' : 'expand-outline'}
              size={15}
              color={colors.textPrimary}
            />
          </Pressable>
        </View>
      </View>

      {/* REAL WEB MERCATOR STREET MAP TILES + EXACT GEO-ALIGNED SVG ROUTE OVERLAY */}
      <View
        style={{ width: '100%', height: mapHeight, overflow: 'hidden', position: 'relative' }}
        onLayout={(e) => {
          const w = Math.round(e.nativeEvent.layout.width);
          if (w > 120 && Math.abs(w - mapWidth) > 4) {
            setMapWidth(w);
          }
        }}
      >
        {projection.tiles.map((tile) => (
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
          width={mapWidth}
          height={mapHeight}
          viewBox={`0 0 ${mapWidth} ${mapHeight}`}
          style={StyleSheet.absoluteFill}
        >
          {projection.tiles.length === 0 ? (
            <>
              <Defs>
                <SvgLinearGradient id="fallbackStreetBg" x1="0" y1="0" x2="1" y2="1">
                  <Stop offset="0" stopColor={isDark ? '#18181B' : '#E2E8F0'} />
                  <Stop offset="1" stopColor={isDark ? '#27272A' : '#F8FAFC'} />
                </SvgLinearGradient>
              </Defs>
              <Rect x="0" y="0" width={mapWidth} height={mapHeight} fill="url(#fallbackStreetBg)" />
            </>
          ) : null}

          {mode === 'radar' ? (
            <>
              {projection.userPt ? (
                <>
                  <Circle
                    cx={projection.userPt.x}
                    cy={projection.userPt.y}
                    r="64"
                    fill="rgba(37,99,235,0.08)"
                    stroke="rgba(37,99,235,0.45)"
                    strokeDasharray="4,4"
                    strokeWidth="1.4"
                  />
                  <Circle
                    cx={projection.userPt.x}
                    cy={projection.userPt.y}
                    r="34"
                    fill="rgba(37,99,235,0.12)"
                    stroke="rgba(37,99,235,0.55)"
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
                      stroke={idx === 0 ? '#16A34A' : '#2563EB'}
                      strokeWidth={idx === 0 ? '3' : '1.6'}
                      strokeDasharray="4,4"
                    />
                  ) : null}
                  <Circle
                    cx={point.x}
                    cy={point.y}
                    r={idx === 0 ? '8.5' : '6.5'}
                    fill={idx === 0 ? '#16A34A' : '#2563EB'}
                    stroke="#FFFFFF"
                    strokeWidth="2.5"
                  />
                  <Rect
                    x={point.x - 42}
                    y={point.y < 38 ? point.y + 11 : point.y - 24}
                    width="84"
                    height="15"
                    rx="7"
                    fill="rgba(15,23,42,0.84)"
                  />
                  <SvgText
                    x={point.x}
                    y={point.y < 38 ? point.y + 21.5 : point.y - 13.5}
                    fontSize="8.5"
                    fontWeight="700"
                    fill="#FFFFFF"
                    textAnchor="middle"
                  >
                    {item.station.name.slice(0, 14)}
                  </SvgText>
                </G>
              ))}
            </>
          ) : (
            <>
              {/* Outer white Google Maps/Uber-style road casing */}
              {projection.stopPts.length > 1 ? (
                <Polyline
                  points={projection.stopPts.map((p) => `${p.point.x},${p.point.y}`).join(' ')}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeOpacity={0.92}
                  strokeWidth="8.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}

              {/* Per-leg official metro colored route segments */}
              {projection.stopPts.slice(0, -1).map(({ stop, point }, idx) => {
                const nextPt = projection.stopPts[idx + 1]?.point;
                if (!nextPt) return null;
                const segStyle = getLineBadgeStyle(stop.lineId, stop.lineName, stop.lineColorHex);
                const isAhead = idx >= resolvedIdx;
                return (
                  <Line
                    key={`seg-${stop.key}`}
                    x1={point.x}
                    y1={point.y}
                    x2={nextPt.x}
                    y2={nextPt.y}
                    stroke={segStyle.stripe}
                    strokeOpacity={isAhead ? 0.72 : 1}
                    strokeWidth="5"
                    {...(isAhead ? { strokeDasharray: '7,4' } : {})}
                    strokeLinecap="round"
                  />
                );
              })}

              {/* Highlight completed route solid */}
              {completedPolyline ? (
                <Polyline
                  points={completedPolyline}
                  fill="none"
                  stroke={lineColor}
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}

              {remainingPolyline && projection.stopPts.length <= 1 ? (
                <Polyline
                  points={remainingPolyline}
                  fill="none"
                  stroke={lineColor}
                  strokeWidth="4.5"
                  strokeDasharray="6,5"
                />
              ) : null}

              {/* Station Nodes + Origin / Interchange / Destination Labels */}
              {projection.stopPts.map(({ stop, point }, idx) => {
                const isFirst = idx === 0;
                const isCurrent = idx === resolvedIdx;
                const isDest = idx === projection.stopPts.length - 1;
                const showLabel = isFirst || isCurrent || stop.isInterchangeHere || isDest;

                return (
                  <G key={stop.key}>
                    <Circle
                      cx={point.x}
                      cy={point.y}
                      r={isFirst || stop.isInterchangeHere || isDest || isCurrent ? '7' : '4'}
                      fill={
                        isFirst
                          ? '#16A34A'
                          : isDest
                            ? '#EF4444'
                            : stop.isInterchangeHere
                              ? '#F59E0B'
                              : '#0F172A'
                      }
                      stroke="#FFFFFF"
                      strokeWidth={isFirst || stop.isInterchangeHere || isDest ? '2.5' : '1.5'}
                    />
                    {showLabel ? (
                      <>
                        <Rect
                          x={point.x - 42}
                          y={point.y < 38 ? point.y + 10 : point.y - 25}
                          width="84"
                          height="15"
                          rx="7"
                          fill="rgba(15,23,42,0.86)"
                        />
                        <SvgText
                          x={point.x}
                          y={point.y < 38 ? point.y + 20.5 : point.y - 14.5}
                          fontSize="8"
                          fontWeight="800"
                          fill={
                            isFirst
                              ? '#86EFAC'
                              : stop.isInterchangeHere
                                ? '#FDE68A'
                                : isDest
                                  ? '#FCA5A5'
                                  : '#FFFFFF'
                          }
                          textAnchor="middle"
                        >
                          {stop.name.slice(0, 14)}
                        </SvgText>
                      </>
                    ) : null}
                  </G>
                );
              })}

              {/* Moving Metro Marker */}
              {activeTrainPoint ? (
                <G>
                  <Circle
                    cx={activeTrainPoint.x}
                    cy={activeTrainPoint.y}
                    r="14"
                    fill={lineColor}
                    fillOpacity={0.28}
                  />
                  <Rect
                    x={activeTrainPoint.x - 10}
                    y={activeTrainPoint.y - 10}
                    width="20"
                    height="20"
                    rx="10"
                    fill={lineColor}
                    stroke="#FFFFFF"
                    strokeWidth="2.2"
                  />
                  <SvgText
                    x={activeTrainPoint.x}
                    y={activeTrainPoint.y + 3.5}
                    fontSize="9.5"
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

          {/* Live GPS Blue "YOU" Marker */}
          {projection.userPt ? (
            <G>
              <Circle
                cx={projection.userPt.x}
                cy={projection.userPt.y}
                r="15"
                fill="#2563EB"
                fillOpacity={0.28}
              />
              <Circle
                cx={projection.userPt.x}
                cy={projection.userPt.y}
                r="7"
                fill="#2563EB"
                stroke="#FFFFFF"
                strokeWidth="2.5"
              />
              <Rect
                x={projection.userPt.x - 16}
                y={projection.userPt.y + 10}
                width="32"
                height="13"
                rx="6.5"
                fill="#1D4ED8"
              />
              <SvgText
                x={projection.userPt.x}
                y={projection.userPt.y + 19.5}
                fontSize="8"
                fontWeight="800"
                fill="#FFFFFF"
                textAnchor="middle"
              >
                YOU
              </SvgText>
            </G>
          ) : null}
        </Svg>

        <View style={styles.attributionBadge} pointerEvents="none">
          <Text style={styles.attributionText}>© OpenStreetMap · CARTO</Text>
        </View>
      </View>

      {/* BOTTOM FLOATING OLA / UBER / RAPIDO LIVE GPS STRIP */}
      <View
        style={[
          styles.bottomOverlayStrip,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
          },
        ]}
      >
        <View style={styles.bottomTextCol}>
          <Text numberOfLines={1} style={[styles.bottomHeadline, { color: colors.textPrimary }]}>
            {mode === 'active'
              ? `${currentStopName ?? 'Route Overview'} → ${nextStopName ?? 'Destination'}`
              : nearbyStations[0]
                ? `Nearest: ${nearbyStations[0].station.name}`
                : `Live ${lineLabel} Map`}
          </Text>
          <Text numberOfLines={1} style={[styles.bottomSub, { color: colors.textSecondary }]}>
            {userCoords
              ? `GPS ${userCoords.lat.toFixed(4)}, ${userCoords.lng.toFixed(4)}${
                  distanceToStopMeters !== null ? ` · ${distanceToStopMeters}m from station` : ''
                }`
              : 'Tap My GPS above to follow your live location'}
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
    borderWidth: 1,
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
    fontSize: 11.5,
    fontWeight: '800',
  },
  topRightBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  followModeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 16,
    borderWidth: 1,
  },
  followModeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  floatingIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attributionBadge: {
    position: 'absolute',
    bottom: 6,
    right: 8,
    backgroundColor: 'rgba(15,23,42,0.58)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  attributionText: {
    color: '#F8FAFC',
    fontSize: 9,
    fontWeight: '600',
  },
  bottomOverlayStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 9,
    borderTopWidth: 1,
  },
  bottomTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  bottomHeadline: {
    fontSize: 13,
    fontWeight: '800',
  },
  bottomSub: {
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
