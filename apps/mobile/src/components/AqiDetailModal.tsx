import { Ionicons } from '@expo/vector-icons';
import type { AirQualityDataDto } from '@metroai/contracts';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getAqiBadgeColors } from '../features/air-quality/useCityAirQuality';
import { useIsDarkMode, useThemeColors } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { MetroAiLogoBadge } from './MetroAiLogo';
import { ProvenanceBadge } from './ProvenanceBadge';

export function AqiDetailModal({
  visible,
  cityName,
  aqiData,
  isRefreshing,
  onRefresh,
  onClose,
}: {
  readonly visible: boolean;
  readonly cityName: string;
  readonly aqiData: AirQualityDataDto | undefined;
  readonly isRefreshing: boolean;
  readonly onRefresh: () => void;
  readonly onClose: () => void;
}) {
  const colors = useThemeColors();
  const isDark = useIsDarkMode();
  const band = aqiData?.band ?? 'unavailable';
  const palette = getAqiBadgeColors(band);
  const aqiValue = aqiData?.aqi ?? null;
  const pm25 = aqiData?.pm25 ?? null;
  const pm10 = aqiData?.pm10 ?? null;
  const scalePct = aqiValue !== null ? Math.min(100, Math.max(4, (aqiValue / 300) * 100)) : 0;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={onClose} />
        <SafeAreaView edges={['bottom']} style={styles.sheetWrap}>
          <View
            style={[
              styles.cardShell,
              {
                backgroundColor: isDark ? '#131E30' : '#F8FBFF',
                borderColor: isDark ? 'rgba(147, 197, 253, 0.28)' : 'rgba(255, 255, 255, 0.96)',
              },
            ]}
          >
            <LinearGradient
              colors={
                isDark
                  ? ['rgba(24, 38, 60, 0.98)', 'rgba(15, 23, 38, 0.96)']
                  : ['rgba(255, 255, 255, 0.98)', 'rgba(235, 244, 255, 0.94)']
              }
              pointerEvents="none"
              style={StyleSheet.absoluteFill}
            />

            <View style={styles.headerRow}>
              <View style={styles.brandGroup}>
                <MetroAiLogoBadge size={34} />
                <View style={styles.headerTextCol}>
                  <Text style={[styles.title, { color: colors.textPrimary }]}>
                    {cityName} Air Quality
                  </Text>
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>
                    Station Vicinity Atmospheric Report
                  </Text>
                </View>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close air quality details"
                onPress={onClose}
                style={[styles.closeBtn, { backgroundColor: colors.chipSurface }]}
              >
                <Ionicons name="close" size={18} color={colors.textPrimary} />
              </Pressable>
            </View>

            <View
              style={[
                styles.heroCard,
                {
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : palette.bg,
                  borderColor: `${palette.accent}44`,
                },
              ]}
            >
              <View style={styles.heroTopRow}>
                <View style={styles.aqiScoreCol}>
                  <Text style={[styles.aqiKicker, { color: colors.textSecondary }]}>US AQI</Text>
                  <Text style={[styles.aqiNumber, { color: palette.accent }]}>
                    {aqiValue !== null ? String(aqiValue) : '--'}
                  </Text>
                </View>

                <View style={styles.heroRightCol}>
                  <View style={[styles.bandPill, { backgroundColor: palette.accent }]}>
                    <Ionicons name="leaf" size={13} color="#FFFFFF" />
                    <Text style={styles.bandPillText}>{aqiData?.label ?? 'Unavailable'}</Text>
                  </View>
                  <Text style={[styles.heroHint, { color: colors.textSecondary }]}>
                    {aqiValue !== null
                      ? 'Estimated station corridor air quality'
                      : 'Connect to internet and tap refresh'}
                  </Text>
                </View>
              </View>

              <View style={styles.scaleWrap}>
                <View style={[styles.scaleTrack, { backgroundColor: colors.border }]}>
                  <LinearGradient
                    colors={['#16A34A', '#0284C7', '#D97706', '#DC2626']}
                    start={{ x: 0, y: 0.5 }}
                    end={{ x: 1, y: 0.5 }}
                    style={styles.scaleGradient}
                  />
                  {aqiValue !== null ? (
                    <View
                      style={[
                        styles.scaleThumb,
                        {
                          left: `${scalePct}%`,
                          borderColor: palette.accent,
                          backgroundColor: '#FFFFFF',
                        },
                      ]}
                    />
                  ) : null}
                </View>
                <View style={styles.scaleLabels}>
                  <Text style={[styles.scaleText, { color: colors.textSecondary }]}>Good</Text>
                  <Text style={[styles.scaleText, { color: colors.textSecondary }]}>Moderate</Text>
                  <Text style={[styles.scaleText, { color: colors.textSecondary }]}>Sensitive</Text>
                  <Text style={[styles.scaleText, { color: colors.textSecondary }]}>Unhealthy</Text>
                </View>
              </View>
            </View>

            <View style={styles.metricsRow}>
              <View
                style={[
                  styles.metricBox,
                  { backgroundColor: colors.chipSurface, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>PM2.5</Text>
                <Text style={[styles.metricValue, { color: colors.textPrimary }]}>
                  {pm25 !== null ? `${pm25}` : '--'}{' '}
                  <Text style={[styles.metricUnit, { color: colors.textSecondary }]}>µg/m³</Text>
                </Text>
              </View>

              <View
                style={[
                  styles.metricBox,
                  { backgroundColor: colors.chipSurface, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>PM10</Text>
                <Text style={[styles.metricValue, { color: colors.textPrimary }]}>
                  {pm10 !== null ? `${pm10}` : '--'}{' '}
                  <Text style={[styles.metricUnit, { color: colors.textSecondary }]}>µg/m³</Text>
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.advisoryBox,
                { backgroundColor: colors.chipSurface, borderColor: colors.border },
              ]}
            >
              <View style={styles.advisoryHeader}>
                <Ionicons name="medkit-outline" size={15} color={colors.accent} />
                <Text style={[styles.advisoryTitle, { color: colors.textPrimary }]}>
                  Commuter Advisory
                </Text>
              </View>
              <Text style={[typography.caption, { color: colors.textSecondary, lineHeight: 19 }]}>
                {aqiData?.advisory ??
                  'Live atmospheric readings are temporarily unavailable. Metro concourses filter indoor platform air cleanly.'}
              </Text>
              {aqiData?.provenance ? (
                <View style={styles.provenanceRow}>
                  <ProvenanceBadge provenance={aqiData.provenance} />
                </View>
              ) : null}
            </View>

            <View style={styles.actionsRow}>
              <Pressable
                accessibilityRole="button"
                onPress={onRefresh}
                disabled={isRefreshing}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: colors.chipSurface, borderColor: colors.border },
                ]}
              >
                {isRefreshing ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <Ionicons name="refresh" size={16} color={colors.accent} />
                )}
                <Text style={[styles.secondaryBtnText, { color: colors.accent }]}>Refresh</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={onClose}
                style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
              >
                <Text style={styles.primaryBtnText}>Done</Text>
              </Pressable>
            </View>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(8, 17, 30, 0.45)',
    justifyContent: 'flex-end',
    padding: spacing.md,
  },
  sheetWrap: {
    width: '100%',
  },
  cardShell: {
    borderRadius: radii.lg + 6,
    borderWidth: 1.5,
    overflow: 'hidden',
    padding: spacing.md + 2,
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  brandGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerTextCol: {
    flex: 1,
    gap: 1,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.md,
    gap: spacing.md,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  aqiScoreCol: {
    minWidth: 74,
  },
  aqiKicker: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  aqiNumber: {
    fontSize: 36,
    fontWeight: '800',
    lineHeight: 40,
  },
  heroRightCol: {
    flex: 1,
    gap: 6,
  },
  bandPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  bandPillText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  heroHint: {
    fontSize: 12,
    lineHeight: 16,
  },
  scaleWrap: {
    gap: 6,
  },
  scaleTrack: {
    height: 8,
    borderRadius: radii.pill,
    overflow: 'visible',
    justifyContent: 'center',
  },
  scaleGradient: {
    height: 8,
    borderRadius: radii.pill,
  },
  scaleThumb: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 3,
    marginLeft: -7,
  },
  scaleLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  scaleText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  metricBox: {
    flex: 1,
    borderRadius: radii.md + 2,
    borderWidth: 1,
    padding: spacing.sm + 4,
    gap: 4,
  },
  metricLabel: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  metricValue: {
    fontSize: 19,
    fontWeight: '700',
  },
  metricUnit: {
    fontSize: 12,
    fontWeight: '600',
  },
  advisoryBox: {
    borderRadius: radii.md + 2,
    borderWidth: 1,
    padding: spacing.sm + 4,
    gap: 6,
  },
  advisoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  advisoryTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  provenanceRow: {
    marginTop: 2,
    alignSelf: 'flex-start',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  secondaryBtn: {
    flex: 1,
    minHeight: layout.minTouchTarget,
    borderRadius: radii.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  primaryBtn: {
    flex: 1.4,
    minHeight: layout.minTouchTarget,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
