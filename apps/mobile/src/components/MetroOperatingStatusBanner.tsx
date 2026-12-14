import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { MetroServiceStatus } from '../features/journey/route-helpers';
import { useThemeColors } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { GlassCard, type BlurTargetRef } from './GlassCard';

export function MetroOperatingStatusBanner({
  status,
  blurTarget,
  compact = false,
}: {
  readonly status: MetroServiceStatus;
  readonly blurTarget?: BlurTargetRef;
  readonly compact?: boolean;
}) {
  const colors = useThemeColors();

  const palette =
    status.state === 'closed'
      ? {
          bg: colors.dangerBg,
          fg: colors.dangerText,
          dot: '#DC2626',
          icon: 'moon-outline' as const,
        }
      : status.state === 'closing_soon'
        ? {
            bg: '#FEF3C7',
            fg: '#B45309',
            dot: '#D97706',
            icon: 'warning-outline' as const,
          }
        : {
            bg: colors.verifiedBg,
            fg: colors.verifiedText,
            dot: '#16A34A',
            icon: 'time-outline' as const,
          };

  return (
    <GlassCard
      {...(blurTarget ? { blurTarget } : {})}
      accentBottomColor={palette.dot}
      contentStyle={[styles.card, compact ? styles.cardCompact : undefined]}
    >
      <View style={styles.topRow}>
        <View style={[styles.badgePill, { backgroundColor: palette.bg }]}>
          <View style={[styles.dot, { backgroundColor: palette.dot }]} />
          <Ionicons name={palette.icon} size={12} color={palette.fg} />
          <Text style={[styles.badgeText, { color: palette.fg }]}>{status.badgeLabel}</Text>
        </View>

        <View style={[styles.countdownPill, { borderColor: colors.border }]}>
          <Text style={[styles.countdownText, { color: palette.fg }]}>{status.countdownLabel}</Text>
        </View>
      </View>

      <Text style={[styles.headline, { color: colors.textPrimary }]}>{status.headline}</Text>
      {!compact ? (
        <Text style={[typography.caption, { color: colors.textSecondary, lineHeight: 16 }]}>
          {status.detail}
        </Text>
      ) : null}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.sm + 2,
    gap: 5,
  },
  cardCompact: {
    paddingVertical: spacing.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  countdownPill: {
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  countdownText: {
    fontSize: 11,
    fontWeight: '700',
  },
  headline: {
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
});
