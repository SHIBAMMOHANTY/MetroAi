import type { ConfidenceLevel, ProvenanceMetadata } from '@metroai/domain';
import { isProvenanceStale } from '@metroai/domain';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useThemeColors } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';

export function formatConfidenceLabel(confidence: ConfidenceLevel, stale: boolean): string {
  const base =
    confidence === 'verified'
      ? 'Verified'
      : confidence === 'user_confirmed'
        ? 'User confirmed'
        : confidence === 'estimated'
          ? 'Estimated'
          : 'Unavailable';

  return stale && confidence !== 'unavailable' ? `${base} (Stale)` : base;
}

export function ProvenanceBadge({ provenance }: { readonly provenance: ProvenanceMetadata }) {
  const colors = useThemeColors();
  const stale = isProvenanceStale(provenance);
  const label = formatConfidenceLabel(provenance.confidence, stale);

  const badgeColors =
    provenance.confidence === 'verified' || provenance.confidence === 'user_confirmed'
      ? stale
        ? { bg: colors.estimatedBg, fg: colors.estimatedText }
        : { bg: colors.verifiedBg, fg: colors.verifiedText }
      : provenance.confidence === 'estimated'
        ? { bg: colors.estimatedBg, fg: colors.estimatedText }
        : { bg: colors.unavailableBg, fg: colors.unavailableText };

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={`Data confidence: ${label}. Source: ${provenance.source}. Observed at ${provenance.observedAt}`}
      style={[styles.badge, { backgroundColor: badgeColors.bg }]}
    >
      <Text style={[typography.caption, { color: badgeColors.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
  },
});
