import { Ionicons } from '@expo/vector-icons';
import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useRef, type ComponentRef } from 'react';
import { Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import trainHeroImage from '../../../assets/images/onboarding-train-hero.jpg';
import { GlassCard } from '../../components/GlassCard';
import { useTranslation } from '../../hooks/useTranslation';
import type { TranslationKey } from '../../i18n/translations';
import { useIsDarkMode, useThemeColors } from '../../theme/ThemeProvider';
import { spacing } from '../../theme/tokens';
import { LanguageCornerButton, OnboardingPagination, PrimaryPillButton } from './OnboardingChrome';

interface HighlightItem {
  readonly id: string;
  readonly icon: keyof typeof Ionicons.glyphMap;
  readonly titleKey: TranslationKey;
}

const HIGHLIGHTS: readonly HighlightItem[] = [
  { id: 'routes', icon: 'flash', titleKey: 'onboardingHighlightRoutes' },
  { id: 'guidance', icon: 'navigate', titleKey: 'onboardingHighlightGuidance' },
  { id: 'crowd', icon: 'stats-chart', titleKey: 'onboardingHighlightCrowd' },
];

export function OnboardingWelcomeStep({ onNext }: { readonly onNext: () => void }) {
  const colors = useThemeColors();
  const { t } = useTranslation();
  const isDark = useIsDarkMode();
  const { width, height } = useWindowDimensions();
  const backdropRef = useRef<ComponentRef<typeof View> | null>(null);
  const fullScreenFrame = { position: 'absolute' as const, top: 0, left: 0, width, height };

  return (
    <View style={[styles.root, { backgroundColor: colors.backgroundSoft }]}>
      <BlurTargetView ref={backdropRef} style={fullScreenFrame}>
        <Image
          source={trainHeroImage}
          accessibilityLabel="Modern elevated metro train"
          resizeMode="cover"
          style={fullScreenFrame}
        />

        <LinearGradient
          colors={
            isDark
              ? [
                  'rgba(10,16,28,0.92)',
                  'rgba(10,16,28,0.72)',
                  'rgba(10,16,28,0.22)',
                  'rgba(10,16,28,0.88)',
                ]
              : [
                  'rgba(232,241,255,0.40)',
                  'rgba(244,248,255,0.0)',
                  'rgba(241,246,255,0.0)',
                  'rgba(239,245,255,0.58)',
                ]
          }
          locations={[0, 0.25, 0.58, 0.96]}
          pointerEvents="none"
          style={fullScreenFrame}
        />
      </BlurTargetView>

      <SafeAreaView style={styles.safeArea}>
        <View style={styles.topSection}>
          <View style={styles.headerRow}>
            <View style={styles.brandRow}>
              <LinearGradient
                colors={['#2563EB', '#0A47C2']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.logoBadge}
              >
                <Text style={styles.logoLetter}>M</Text>
              </LinearGradient>
              <Text style={[styles.brandName, { color: colors.textPrimary }]}>MetroAI</Text>
            </View>

            <LanguageCornerButton blurTarget={backdropRef} />
          </View>

          <View style={styles.headlineBlock}>
            <Text style={[styles.heroTitle, { color: colors.textPrimary }]}>
              {t('onboardingWelcomeTitle')}
            </Text>
            <Text
              style={[styles.heroSubtitle, { color: isDark ? '#E2E8F0' : colors.textSecondary }]}
            >
              {t('onboardingWelcomeSubtitle')}
            </Text>
          </View>
        </View>

        <View style={styles.bottomSection}>
          <View style={styles.highlightsRow}>
            {HIGHLIGHTS.map((item) => (
              <GlassCard
                key={item.id}
                blurTarget={backdropRef}
                style={styles.highlightCardOuter}
                contentStyle={styles.highlightCardInner}
              >
                <View style={[styles.highlightIcon, { backgroundColor: colors.accentSoft }]}>
                  <Ionicons name={item.icon} size={20} color={colors.accent} />
                </View>
                <Text style={[styles.highlightLabel, { color: colors.textPrimary }]}>
                  {t(item.titleKey)}
                </Text>
              </GlassCard>
            ))}
          </View>

          <OnboardingPagination activeIndex={0} totalSteps={4} />
          <PrimaryPillButton
            label={t('onboardingGetStarted')}
            showArrow
            blurTarget={backdropRef}
            onPress={onNext}
          />
        </View>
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
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  topSection: {
    gap: spacing.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0A47C2',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  logoLetter: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '800',
  },
  brandName: {
    fontSize: 23,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  headlineBlock: {
    gap: 10,
  },
  heroTitle: {
    fontSize: 32,
    fontWeight: '800',
    lineHeight: 38,
    letterSpacing: -0.6,
  },
  heroSubtitle: {
    fontSize: 16,
    fontWeight: '400',
    lineHeight: 23,
  },
  bottomSection: {
    gap: spacing.md + 2,
  },
  highlightsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  highlightCardOuter: {
    flex: 1,
  },
  highlightCardInner: {
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 8,
  },
  highlightIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  highlightLabel: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 17,
    textAlign: 'center',
  },
});
