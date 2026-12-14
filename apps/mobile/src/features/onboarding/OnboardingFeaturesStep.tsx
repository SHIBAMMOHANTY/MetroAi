import { Ionicons } from '@expo/vector-icons';
import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useRef, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GlassCard } from '../../components/GlassCard';
import { useTranslation } from '../../hooks/useTranslation';
import { useThemeColors } from '../../theme/ThemeProvider';
import { spacing, typography } from '../../theme/tokens';
import { OnboardingPagination, OnboardingTopBar, PrimaryPillButton } from './OnboardingChrome';
import { FeatureThumbnail, type FeatureThumbnailKind } from './OnboardingFeatureThumbnails';

interface FeatureCardSpec {
  readonly id: FeatureThumbnailKind;
  readonly icon: keyof typeof Ionicons.glyphMap;
  readonly title: string;
  readonly description: string;
}

const FEATURE_CARDS: readonly FeatureCardSpec[] = [
  {
    id: 'plan',
    icon: 'git-branch-outline',
    title: 'Plan & Compare',
    description: 'Find the best route, time and nearest metro.',
  },
  {
    id: 'ar',
    icon: 'cube-outline',
    title: 'Navigate with AR',
    description: 'Get step-by-step indoor navigation at stations.',
  },
  {
    id: 'crowd',
    icon: 'people-outline',
    title: 'Travel Smarter',
    description: 'Check crowd, choose the best coach and exit.',
  },
  {
    id: 'commute',
    icon: 'calendar-outline',
    title: 'Your Daily Commute',
    description: 'Set office time, get reminders and never be late.',
  },
];

export function OnboardingFeaturesStep({
  onBack,
  onSkip,
  onNext,
}: {
  readonly onBack: () => void;
  readonly onSkip: () => void;
  readonly onNext: () => void;
}) {
  const colors = useThemeColors();
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const backdropRef = useRef<ComponentRef<typeof View> | null>(null);
  const fullScreenFrame = { position: 'absolute' as const, top: 0, left: 0, width, height };

  return (
    <View style={[styles.root, { backgroundColor: colors.backgroundSoft }]}>
      <BlurTargetView ref={backdropRef} style={fullScreenFrame}>
        <LinearGradient
          colors={[colors.backgroundSoft, colors.background, colors.backgroundSoft]}
          style={fullScreenFrame}
        />
      </BlurTargetView>

      <SafeAreaView style={styles.safeArea}>
        <OnboardingTopBar onBack={onBack} onSkip={onSkip} blurTarget={backdropRef} />

        <View style={styles.headerBlock}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {t('onboardingFeaturesTitle')}
          </Text>
          <Text style={[typography.body, { color: colors.textSecondary, textAlign: 'center' }]}>
            {t('onboardingFeaturesSubtitle')}
          </Text>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.cardsList}
          showsVerticalScrollIndicator={false}
        >
          {FEATURE_CARDS.map((card) => (
            <GlassCard key={card.id} blurTarget={backdropRef} contentStyle={styles.cardInner}>
              <View style={[styles.leftIconBox, { backgroundColor: colors.accentSoft }]}>
                <Ionicons name={card.icon} size={22} color={colors.accent} />
              </View>

              <View style={styles.cardBody}>
                <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>{card.title}</Text>
                <Text style={[styles.cardDesc, { color: colors.textSecondary }]}>
                  {card.description}
                </Text>
              </View>

              <FeatureThumbnail kind={card.id} />
            </GlassCard>
          ))}
        </ScrollView>

        <View style={styles.footer}>
          <OnboardingPagination activeIndex={2} totalSteps={4} />
          <PrimaryPillButton
            label={t('onboardingNext')}
            showArrow
            arrowPlacement="inline"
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
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    gap: spacing.md,
  },
  headerBlock: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    lineHeight: 32,
    textAlign: 'center',
    letterSpacing: -0.4,
  },
  scroll: {
    flex: 1,
  },
  cardsList: {
    gap: 12,
    paddingVertical: 4,
  },
  cardInner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 12,
  },
  leftIconBox: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
    gap: 3,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 20,
  },
  cardDesc: {
    fontSize: 12.5,
    fontWeight: '400',
    lineHeight: 17,
  },
  footer: {
    gap: spacing.md,
  },
});
