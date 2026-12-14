import { Ionicons } from '@expo/vector-icons';
import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useMemo, useRef, type ComponentRef } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import benefitsRobotHero from '../assets/images/benefits-robot-hero.jpg';
import { GlassCard } from '../src/components/GlassCard';
import { computeCommuterProgress } from '../src/features/journey/route-helpers';
import { PrimaryPillButton } from '../src/features/onboarding/OnboardingChrome';
import { useResponsiveLayout } from '../src/hooks/useResponsiveLayout';
import { useSessionStore } from '../src/state/session-store';
import { useIsDarkMode, useThemeColors } from '../src/theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../src/theme/tokens';

export default function BenefitsScreen() {
  const colors = useThemeColors();
  const isDark = useIsDarkMode();
  const router = useRouter();
  const metrics = useResponsiveLayout();
  const backdropRef = useRef<ComponentRef<typeof View> | null>(null);
  const fullScreenFrame = {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    width: metrics.width,
    height: metrics.height,
  };
  const heroHeight = metrics.isCompactHeight ? 220 : 250;

  const hasCompletedOnboarding = useSessionStore((s) => s.hasCompletedOnboarding);
  const homeStation = useSessionStore((s) => s.homeStation);
  const officeStation = useSessionStore((s) => s.officeStation);
  const routesPlannedCount = useSessionStore((s) => s.routesPlannedCount);
  const savedRoutes = useSessionStore((s) => s.savedRoutes);
  const journeysStartedCount = useSessionStore((s) => s.journeysStartedCount);
  const cameraOptIn = useSessionStore((s) => s.cameraOptIn);

  const stats = useMemo(
    () =>
      computeCommuterProgress({
        hasCompletedOnboarding,
        hasHomeStation: homeStation !== null,
        hasOfficeStation: officeStation !== null,
        routesPlannedCount,
        savedRoutesCount: savedRoutes.length,
        journeysStartedCount,
      }),
    [
      hasCompletedOnboarding,
      homeStation,
      officeStation,
      routesPlannedCount,
      savedRoutes.length,
      journeysStartedCount,
    ],
  );

  const plannedDone = Math.min(routesPlannedCount, 5);
  const shortcutsDone = (homeStation ? 1 : 0) + (officeStation ? 1 : 0);
  const navigationReady = cameraOptIn || journeysStartedCount > 0;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <BlurTargetView ref={backdropRef} style={fullScreenFrame}>
        <LinearGradient
          colors={[colors.backgroundSoft, colors.background, colors.backgroundSoft]}
          style={fullScreenFrame}
        />

        <View style={[styles.heroBanner, { width: metrics.width, height: heroHeight }]}>
          <Image
            source={benefitsRobotHero}
            accessibilityLabel="MetroAI assistant mascot"
            resizeMode="cover"
            style={{ width: metrics.width, height: heroHeight }}
          />
          <LinearGradient
            colors={
              isDark
                ? ['rgba(11,17,26,0.55)', 'rgba(11,17,26,0.12)', colors.background]
                : ['rgba(232,241,255,0.35)', 'rgba(244,247,252,0.08)', colors.background]
            }
            locations={[0, 0.55, 1]}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          />
        </View>
      </BlurTargetView>

      <SafeAreaView
        style={[styles.safeArea, { paddingHorizontal: metrics.horizontalPadding }]}
        edges={['top', 'bottom', 'left', 'right']}
      >
        <View style={styles.topBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={() => router.back()}
          >
            <GlassCard
              isInteractive
              blurTarget={backdropRef}
              style={styles.backOuter}
              contentStyle={styles.backInner}
            >
              <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
            </GlassCard>
          </Pressable>

          <Pressable accessibilityRole="button" onPress={() => router.back()}>
            <GlassCard
              isInteractive
              blurTarget={backdropRef}
              style={styles.donePillOuter}
              contentStyle={styles.donePillInner}
            >
              <Text style={[typography.caption, { color: colors.textPrimary, fontWeight: '700' }]}>
                Close
              </Text>
            </GlassCard>
          </Pressable>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.scrollContent, { gap: metrics.sectionGap }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.heroHeadline}>
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              Unlock Benefits{'\n'}with MetroAI!
            </Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              Plan trips, explore navigation, and track your commuter readiness.
            </Text>
          </View>

          <GlassCard
            blurTarget={backdropRef}
            accentBottomColor="#2563EB"
            contentStyle={styles.passportInner}
          >
            <View style={styles.passportHeaderRow}>
              <Text style={[styles.sectionHeading, { color: colors.textPrimary }]}>
                Your Metro Passport
              </Text>
              <Ionicons name="shield-checkmark" size={18} color={colors.accent} />
            </View>

            <View style={styles.passportMetricsRow}>
              <View style={styles.passportLeft}>
                <LinearGradient colors={['#3B82F6', '#0A47C2']} style={styles.levelHex}>
                  <Text style={styles.levelHexLetter}>M</Text>
                </LinearGradient>
                <View>
                  <Text style={[styles.levelBig, { color: colors.textPrimary }]}>
                    Level {stats.level}
                  </Text>
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>
                    {stats.title}
                  </Text>
                </View>
              </View>

              <View style={styles.passportDivider} />

              <View style={styles.passportRight}>
                <Ionicons name="star" size={24} color="#F59E0B" />
                <View>
                  <Text style={[styles.levelBig, { color: colors.textPrimary }]}>{stats.xp}</Text>
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>Points</Text>
                </View>
              </View>
            </View>
          </GlassCard>

          <Text style={[styles.sectionHeading, { color: colors.textPrimary, marginTop: 4 }]}>
            Your Journey Goals
          </Text>

          <Pressable accessibilityRole="button" onPress={() => router.replace('/(tabs)/plan')}>
            <GlassCard
              isInteractive
              blurTarget={backdropRef}
              accentBottomColor="#F59E0B"
              contentStyle={styles.goalInner}
            >
              <View style={[styles.goalIconBox, { backgroundColor: '#FEF3C7' }]}>
                <Ionicons name="trophy" size={20} color="#D97706" />
              </View>
              <View style={styles.goalBody}>
                <View style={styles.goalTopRow}>
                  <Text style={[styles.goalTitle, { color: colors.textPrimary }]}>
                    Plan 5 metro routes
                  </Text>
                  <Text style={[styles.goalReward, { color: '#B45309' }]}>+50 XP</Text>
                </View>
                <View style={styles.goalProgressRow}>
                  <View style={[styles.goalTrack, { backgroundColor: 'rgba(15,27,51,0.1)' }]}>
                    <View
                      style={[
                        styles.goalFill,
                        {
                          width: `${Math.round((plannedDone / 5) * 100)}%`,
                          backgroundColor: colors.accent,
                        },
                      ]}
                    />
                  </View>
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>
                    {plannedDone} / 5
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
            </GlassCard>
          </Pressable>

          <Pressable accessibilityRole="button" onPress={() => router.replace('/(tabs)/journey')}>
            <GlassCard
              isInteractive
              blurTarget={backdropRef}
              accentBottomColor="#16A34A"
              contentStyle={styles.goalInner}
            >
              <View style={[styles.goalIconBox, { backgroundColor: colors.verifiedBg }]}>
                <Ionicons name="compass" size={20} color={colors.verifiedText} />
              </View>
              <View style={styles.goalBody}>
                <Text style={[styles.goalTitle, { color: colors.textPrimary }]}>
                  Explore 2D / AR Navigation
                </Text>
                <Text
                  style={[
                    typography.caption,
                    { color: navigationReady ? colors.verifiedText : colors.textSecondary },
                  ]}
                >
                  {navigationReady ? 'Ready & Completed!' : 'Start a journey or enable AR'}
                </Text>
              </View>
              {navigationReady ? (
                <Ionicons name="checkmark-circle" size={22} color={colors.accent} />
              ) : (
                <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
              )}
            </GlassCard>
          </Pressable>

          <Pressable accessibilityRole="button" onPress={() => router.back()}>
            <GlassCard
              isInteractive
              blurTarget={backdropRef}
              accentBottomColor="#7C3AED"
              contentStyle={styles.goalInner}
            >
              <View style={[styles.goalIconBox, { backgroundColor: '#EDE9FE' }]}>
                <Ionicons name="home" size={19} color="#6D28D9" />
              </View>
              <View style={styles.goalBody}>
                <View style={styles.goalTopRow}>
                  <Text style={[styles.goalTitle, { color: colors.textPrimary }]}>
                    Set Home & Office shortcuts
                  </Text>
                  <Text style={[styles.goalReward, { color: '#6D28D9' }]}>{shortcutsDone} / 2</Text>
                </View>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  One-tap commute planning from Home screen
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
            </GlassCard>
          </Pressable>
        </ScrollView>

        <GlassCard
          blurTarget={backdropRef}
          accentBottomColor={colors.accent}
          contentStyle={styles.bottomCalloutInner}
        >
          <View style={[styles.giftBox, { backgroundColor: colors.accentSoft }]}>
            <Ionicons name="gift" size={28} color={colors.accent} />
          </View>
          <View style={styles.calloutRight}>
            <Text style={[styles.calloutTitle, { color: colors.textPrimary }]}>
              Keep Travelling Smarter!
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              Plan more journeys to level up your Metro Passport.
            </Text>
            <PrimaryPillButton
              label="Let's Go"
              showArrow
              arrowPlacement="inline"
              blurTarget={backdropRef}
              onPress={() => router.replace('/(tabs)/plan')}
            />
          </View>
        </GlassCard>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  heroBanner: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  safeArea: {
    flex: 1,
    paddingTop: spacing.xs,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backOuter: {
    borderRadius: radii.pill,
  },
  backInner: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donePillOuter: {
    borderRadius: radii.pill,
  },
  donePillInner: {
    minHeight: 38,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: spacing.md,
  },
  heroHeadline: {
    maxWidth: '64%',
    marginTop: 6,
    marginBottom: 18,
    gap: 6,
  },
  title: {
    fontSize: 25,
    fontWeight: '800',
    lineHeight: 30,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: '800',
  },
  passportInner: {
    padding: 14,
    gap: 12,
  },
  passportHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  passportMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  passportLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  levelHex: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelHexLetter: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
  },
  levelBig: {
    fontSize: 18,
    fontWeight: '800',
  },
  passportDivider: {
    width: 1,
    height: 36,
    backgroundColor: 'rgba(148, 163, 184, 0.35)',
    marginHorizontal: 10,
  },
  passportRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  goalInner: {
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  goalIconBox: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalBody: {
    flex: 1,
    gap: 4,
  },
  goalTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  goalTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  goalReward: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  goalProgressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  goalTrack: {
    flex: 1,
    height: 7,
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  goalFill: {
    height: '100%',
    borderRadius: radii.pill,
  },
  bottomCalloutInner: {
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  giftBox: {
    width: 56,
    height: 56,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calloutRight: {
    flex: 1,
    gap: 6,
  },
  calloutTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
});
