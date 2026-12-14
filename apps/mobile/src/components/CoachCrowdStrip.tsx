import { Ionicons } from '@expo/vector-icons';
import type { CoachGuidanceDto } from '@metroai/contracts';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { useThemeColors } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { ProvenanceBadge } from './ProvenanceBadge';

interface CoachVisual {
  readonly bg: string;
  readonly fg: string;
  readonly border: string;
  readonly tag: string;
}

function getCoachVisual(
  level: CoachGuidanceDto['coaches'][number]['relativeLoad'],
  isLadiesCoach: boolean,
): CoachVisual {
  if (isLadiesCoach) {
    return { bg: '#FDF2F8', fg: '#9D174D', border: '#F472B6', tag: 'Ladies' };
  }
  switch (level) {
    case 'low':
      return { bg: '#F0FDF4', fg: '#15803D', border: '#4ADE80', tag: 'Light' };
    case 'moderate':
      return { bg: '#FFFBEB', fg: '#B45309', border: '#FBBF24', tag: 'Mod' };
    case 'high':
      return { bg: '#FEF2F2', fg: '#B91C1C', border: '#F87171', tag: 'Busy' };
    default:
      return { bg: '#F8FAFC', fg: '#475569', border: '#CBD5E1', tag: 'N/A' };
  }
}

export function CoachCrowdStrip({
  guidance,
  compact = false,
}: {
  readonly guidance: CoachGuidanceDto;
  readonly compact?: boolean;
}) {
  const colors = useThemeColors();
  const metrics = useResponsiveLayout();
  const carHeight = compact ? 50 : metrics.isCompactWidth ? 58 : 66;

  return (
    <View
      style={[
        styles.card,
        {
          borderColor: colors.border,
          backgroundColor: colors.chipSurface,
          padding: compact ? spacing.sm : spacing.sm + 2,
          gap: compact ? 5 : 7,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <Ionicons name="train-outline" size={15} color={colors.accent} />
          <Text style={[styles.title, { color: colors.textPrimary }]}>Cabin & Coach Guide</Text>
        </View>
        <ProvenanceBadge provenance={guidance.provenance} />
      </View>

      <View style={styles.legendRow}>
        <Text style={[styles.legendSide, { color: '#9D174D' }]}>◀ Engine · C1 Ladies</Text>
        <Text style={[styles.legendSide, { color: '#15803D' }]}>Rear · Lighter ▶</Text>
      </View>

      <View style={styles.trainRow}>
        {guidance.coaches.map((coach, idx) => {
          const isLadies = coach.coachNumber === 1;
          const vis = getCoachVisual(coach.relativeLoad, isLadies);
          const isFrontCar = idx === 0;

          return (
            <View
              key={coach.coachNumber}
              style={[
                styles.coachCar,
                {
                  minHeight: carHeight,
                  backgroundColor: vis.bg,
                  borderColor: coach.recommendedForExitOrTransfer ? colors.accent : vis.border,
                  borderTopLeftRadius: isFrontCar ? 14 : radii.sm,
                  borderBottomLeftRadius: isFrontCar ? 10 : radii.sm,
                },
              ]}
            >
              <View style={styles.carTopSlot}>
                {isLadies ? (
                  <Ionicons name="woman" size={12} color="#9D174D" />
                ) : coach.recommendedForExitOrTransfer ? (
                  <Ionicons name="checkmark-circle" size={12} color={colors.accent} />
                ) : (
                  <View style={[styles.carWindowBar, { backgroundColor: vis.border }]} />
                )}
              </View>

              <Text style={[styles.coachNum, { color: vis.fg }]}>C{coach.coachNumber}</Text>

              <View
                style={[
                  styles.statusTag,
                  {
                    backgroundColor: coach.recommendedForExitOrTransfer
                      ? colors.accent
                      : 'rgba(255,255,255,0.85)',
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.statusTagText,
                    {
                      color: coach.recommendedForExitOrTransfer ? '#FFFFFF' : vis.fg,
                    },
                  ]}
                >
                  {coach.recommendedForExitOrTransfer ? 'Best' : vis.tag}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      {!compact ? (
        <Text style={[typography.caption, { color: colors.textSecondary }]}>
          Coach 1 reserved for Ladies · {guidance.advisoryNote}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.md,
    borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.84)',
    padding: spacing.sm + 2,
    gap: 7,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    flexWrap: 'wrap',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  legendSide: {
    fontSize: 11,
    fontWeight: '700',
  },
  trainRow: {
    flexDirection: 'row',
    gap: 4,
    alignItems: 'stretch',
  },
  coachCar: {
    flex: 1,
    flexBasis: 0,
    borderRadius: radii.sm,
    borderWidth: 1.5,
    paddingVertical: 5,
    paddingHorizontal: 2,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  carTopSlot: {
    height: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  carWindowBar: {
    width: 14,
    height: 3,
    borderRadius: 2,
    opacity: 0.75,
  },
  coachNum: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  statusTag: {
    borderRadius: radii.pill,
    paddingHorizontal: 4,
    paddingVertical: 1.5,
    minWidth: 32,
    alignItems: 'center',
  },
  statusTagText: {
    fontSize: 9.5,
    fontWeight: '800',
  },
});
