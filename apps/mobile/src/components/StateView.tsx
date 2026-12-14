import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useThemeColors } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';

export type ViewStatusKind =
  'loading' | 'empty' | 'offline' | 'stale' | 'permission_denied' | 'error';

export interface StateViewProps {
  readonly kind: ViewStatusKind;
  readonly title: string;
  readonly message: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly transparent?: boolean;
}

export function StateView({
  kind,
  title,
  message,
  actionLabel,
  onAction,
  transparent = false,
}: StateViewProps) {
  const colors = useThemeColors();

  return (
    <View
      accessible
      style={[
        styles.container,
        transparent
          ? styles.containerTransparent
          : {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth: 1,
            },
      ]}
    >
      {kind === 'loading' ? <ActivityIndicator color={colors.accent} /> : null}
      <Text style={[typography.heading, { color: colors.textPrimary, textAlign: 'center' }]}>
        {title}
      </Text>
      <Text style={[typography.body, { color: colors.textSecondary, textAlign: 'center' }]}>
        {message}
      </Text>
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          onPress={onAction}
          style={[
            styles.button,
            {
              backgroundColor: colors.accent,
              minHeight: layout.minTouchTarget,
              minWidth: layout.minTouchTarget,
            },
          ]}
        >
          <Text style={[typography.caption, { color: colors.accentText }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.lg,
    borderRadius: radii.md,
    alignItems: 'center',
    gap: spacing.sm,
  },
  containerTransparent: {
    padding: spacing.md,
    backgroundColor: 'transparent',
  },
  button: {
    marginTop: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
