import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { GlassCard, useResolvedBlurTarget, type BlurTargetRef } from '../../components/GlassCard';
import { LanguagePickerModal } from '../../components/LanguagePickerModal';
import { useTranslation } from '../../hooks/useTranslation';
import { useThemeColors } from '../../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../../theme/tokens';

export function OnboardingPagination({
  activeIndex,
  totalSteps = 4,
}: {
  readonly activeIndex: number;
  readonly totalSteps?: number;
}) {
  const colors = useThemeColors();
  const indices = Array.from({ length: totalSteps }, (_, i) => i);

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={`Step ${activeIndex + 1} of ${totalSteps}`}
      style={styles.dotsRow}
    >
      {indices.map((index) => {
        const active = index === activeIndex;
        return (
          <View
            key={index}
            style={[
              styles.dot,
              {
                backgroundColor: active ? colors.accent : '#C8D6EC',
              },
            ]}
          />
        );
      })}
    </View>
  );
}

export function PrimaryPillButton({
  label,
  showArrow = false,
  arrowPlacement = 'right',
  loading = false,
  blurTarget,
  onPress,
}: {
  readonly label: string;
  readonly showArrow?: boolean;
  readonly arrowPlacement?: 'right' | 'inline';
  readonly loading?: boolean;
  readonly blurTarget?: BlurTargetRef;
  readonly onPress: () => void;
}) {
  const colors = useThemeColors();
  const liquidGlassSupported = isLiquidGlassAvailable();
  const androidBlurBound = useResolvedBlurTarget(
    Platform.OS === 'android' ? blurTarget : undefined,
  );

  const innerContent = (
    <View style={[styles.pillInner, { minHeight: 54 }]}>
      {loading ? (
        <ActivityIndicator color={colors.accentText} />
      ) : (
        <View
          style={[
            styles.pillContent,
            arrowPlacement === 'inline' ? styles.pillContentInline : null,
          ]}
        >
          <Text style={[styles.pillLabel, { color: colors.accentText }]}>{label}</Text>
          {showArrow ? (
            <View style={arrowPlacement === 'right' ? styles.pillArrowRight : null}>
              <Ionicons name="arrow-forward" size={20} color={colors.accentText} />
            </View>
          ) : null}
        </View>
      )}
    </View>
  );

  return (
    <Pressable
      accessibilityRole="button"
      disabled={loading}
      onPress={onPress}
      style={({ pressed }) => [styles.pillShadow, { opacity: pressed || loading ? 0.88 : 1 }]}
    >
      {liquidGlassSupported ? (
        <GlassView
          glassEffectStyle="regular"
          isInteractive
          tintColor="rgba(16, 82, 224, 0.54)"
          style={styles.pillGlass}
        >
          <LinearGradient
            colors={['rgba(255, 255, 255, 0.34)', 'rgba(255, 255, 255, 0.04)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            pointerEvents="none"
            style={styles.pillTopSheen}
          />
          {innerContent}
        </GlassView>
      ) : Platform.OS === 'android' && !blurTarget ? (
        <View style={[styles.pillGlass, styles.androidPillFrosted]}>
          <LinearGradient
            colors={['#4A86F4', '#205FE0']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          />
          <LinearGradient
            colors={['rgba(255, 255, 255, 0.44)', 'rgba(255, 255, 255, 0.0)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            pointerEvents="none"
            style={styles.pillTopSheen}
          />
          {innerContent}
        </View>
      ) : (
        <BlurView
          key={Platform.OS === 'android' && androidBlurBound ? 'pill-blur-bound' : 'pill-blur-init'}
          intensity={Platform.OS === 'android' ? 32 : 28}
          tint="light"
          blurMethod={blurTarget ? 'dimezisBlurView' : 'none'}
          {...(blurTarget ? { blurTarget } : {})}
          style={[
            styles.pillGlass,
            Platform.OS === 'android' ? { borderColor: 'rgba(255, 255, 255, 0.72)' } : undefined,
          ]}
        >
          <LinearGradient
            colors={
              Platform.OS === 'android'
                ? ['rgba(74, 134, 244, 0.78)', 'rgba(32, 95, 224, 0.86)']
                : ['rgba(24, 96, 245, 0.60)', 'rgba(10, 62, 184, 0.68)']
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          />
          <LinearGradient
            colors={['rgba(255, 255, 255, 0.44)', 'rgba(255, 255, 255, 0.0)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            pointerEvents="none"
            style={styles.pillTopSheen}
          />
          {innerContent}
        </BlurView>
      )}
    </Pressable>
  );
}

export function LanguageCornerButton({
  blurTarget,
  showHintDot = false,
}: {
  readonly blurTarget?: BlurTargetRef;
  readonly showHintDot?: boolean;
}) {
  const colors = useThemeColors();
  const { t } = useTranslation();
  const [pickerVisible, setPickerVisible] = useState(false);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('chooseLanguageTitle')}
        onPress={() => setPickerVisible(true)}
      >
        <GlassCard
          isInteractive
          {...(blurTarget ? { blurTarget } : {})}
          style={styles.langPillOuter}
          contentStyle={styles.langPillInner}
        >
          <Ionicons name="language" size={14} color={colors.accent} />
          <Text style={[styles.langPillText, { color: colors.accent }]}>{t('langCodeShort')}</Text>
          <Ionicons name="chevron-down" size={12} color={colors.accent} />
          {showHintDot ? (
            <View style={[styles.langHintDot, { backgroundColor: colors.accent }]} />
          ) : null}
        </GlassCard>
      </Pressable>

      <LanguagePickerModal visible={pickerVisible} onClose={() => setPickerVisible(false)} />
    </>
  );
}

export function OnboardingTopBar({
  onBack,
  onSkip,
  blurTarget,
  backIcon = 'arrow-back',
  showLanguageButton = true,
  localLangDot = false,
}: {
  readonly onBack?: () => void;
  readonly onSkip?: () => void;
  readonly blurTarget?: BlurTargetRef;
  readonly backIcon?: 'arrow-back' | 'chevron-back';
  readonly showLanguageButton?: boolean;
  readonly localLangDot?: boolean;
}) {
  const colors = useThemeColors();
  const { t } = useTranslation();

  return (
    <View style={styles.topBar}>
      {onBack ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={onBack}>
          <GlassCard
            isInteractive
            {...(blurTarget ? { blurTarget } : {})}
            style={styles.iconButtonOuter}
            contentStyle={styles.iconButtonInner}
          >
            <Ionicons name={backIcon} size={20} color={colors.textPrimary} />
          </GlassCard>
        </Pressable>
      ) : (
        <View style={{ width: layout.minTouchTarget }} />
      )}

      <View style={styles.topRightRow}>
        {onSkip ? (
          <Pressable
            accessibilityRole="button"
            onPress={onSkip}
            style={[styles.skipButton, { minHeight: layout.minTouchTarget }]}
          >
            <Text style={[typography.body, { color: colors.textSecondary, fontWeight: '600' }]}>
              {t('onboardingSkip')}
            </Text>
          </Pressable>
        ) : null}
        {showLanguageButton ? (
          <LanguageCornerButton
            {...(blurTarget ? { blurTarget } : {})}
            showHintDot={localLangDot}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: radii.pill,
  },
  pillShadow: {
    width: '100%',
    borderRadius: radii.pill,
    ...(Platform.OS === 'ios'
      ? {
          shadowColor: '#0A3D9E',
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.24,
          shadowRadius: 14,
        }
      : {}),
  },
  pillGlass: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.58)',
    overflow: 'hidden',
  },
  androidPillFrosted: {
    backgroundColor: '#2B6CEB',
    borderColor: 'rgba(255, 255, 255, 0.70)',
  },
  pillTopSheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 26,
  },
  pillInner: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  pillContent: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillContentInline: {
    gap: 8,
  },
  pillLabel: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.1,
    includeFontPadding: false,
  },
  pillArrowRight: {
    position: 'absolute',
    right: 4,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  langPillOuter: {
    borderRadius: radii.pill,
  },
  langPillInner: {
    minHeight: layout.minTouchTarget,
    minWidth: layout.minTouchTarget,
    paddingHorizontal: 12,
    flexDirection: 'row',
    gap: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langPillText: {
    fontSize: 13,
    fontWeight: '700',
    includeFontPadding: false,
  },
  langHintDot: {
    width: 6,
    height: 6,
    borderRadius: radii.pill,
  },
  iconButtonOuter: {
    borderRadius: radii.pill,
  },
  iconButtonInner: {
    minWidth: layout.minTouchTarget,
    minHeight: layout.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipButton: {
    paddingHorizontal: spacing.sm,
    justifyContent: 'center',
  },
});
