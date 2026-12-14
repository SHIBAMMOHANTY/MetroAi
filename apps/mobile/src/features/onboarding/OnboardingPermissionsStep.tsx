import { Ionicons } from '@expo/vector-icons';
import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useRef, type ComponentRef } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import locationHeroImage from '../../../assets/images/onboarding-location-hero.jpg';
import { GlassCard } from '../../components/GlassCard';
import { useTranslation } from '../../hooks/useTranslation';
import { useIsDarkMode, useThemeColors } from '../../theme/ThemeProvider';
import { layout, spacing, typography } from '../../theme/tokens';
import { OnboardingTopBar, PrimaryPillButton } from './OnboardingChrome';

interface PermissionRowItem {
  readonly id: 'location' | 'notifications' | 'camera';
  readonly icon: keyof typeof Ionicons.glyphMap;
  readonly title: string;
  readonly optionalTag?: string;
  readonly subtitle: string;
  readonly value: boolean;
  readonly onChange: (next: boolean) => void;
}

export function OnboardingPermissionsStep({
  locationOptIn,
  notificationsOptIn,
  cameraOptIn,
  isSubmitting,
  onChangeLocation,
  onChangeNotifications,
  onChangeCamera,
  onBack,
  onAllowAndContinue,
}: {
  readonly locationOptIn: boolean;
  readonly notificationsOptIn: boolean;
  readonly cameraOptIn: boolean;
  readonly isSubmitting: boolean;
  readonly onChangeLocation: (next: boolean) => void;
  readonly onChangeNotifications: (next: boolean) => void;
  readonly onChangeCamera: (next: boolean) => void;
  readonly onBack: () => void;
  readonly onAllowAndContinue: () => void;
}) {
  const colors = useThemeColors();
  const { t } = useTranslation();
  const isDark = useIsDarkMode();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const backdropRef = useRef<ComponentRef<typeof View> | null>(null);
  const fullScreenFrame = { position: 'absolute' as const, top: 0, left: 0, width, height };
  const heroHeight = Math.max(245, Math.round(height * 0.34));
  const spacerHeight = Math.max(135, heroHeight - insets.top - 72);

  const rows: readonly PermissionRowItem[] = [
    {
      id: 'location',
      icon: 'navigate-outline',
      title: 'Location',
      subtitle: 'Find nearby stations and show accurate routes.',
      value: locationOptIn,
      onChange: onChangeLocation,
    },
    {
      id: 'notifications',
      icon: 'notifications-outline',
      title: 'Notifications',
      subtitle: 'Get train updates, alerts and journey reminders.',
      value: notificationsOptIn,
      onChange: onChangeNotifications,
    },
    {
      id: 'camera',
      icon: 'camera-outline',
      title: 'Camera',
      optionalTag: '(Optional)',
      subtitle: 'Use AR navigation inside metro stations.',
      value: cameraOptIn,
      onChange: onChangeCamera,
    },
  ];

  return (
    <View style={[styles.root, { backgroundColor: colors.backgroundSoft }]}>
      <BlurTargetView ref={backdropRef} style={fullScreenFrame}>
        <LinearGradient
          colors={[colors.backgroundSoft, colors.background, colors.backgroundSoft]}
          style={fullScreenFrame}
        />

        <View style={[styles.heroBanner, { top: 0, width, height: heroHeight }]}>
          <Image
            source={locationHeroImage}
            accessibilityLabel="Location pin over metro skyline"
            resizeMode="cover"
            style={{ width, height: heroHeight }}
          />
          <LinearGradient
            colors={
              isDark
                ? ['rgba(11,17,26,0.0)', colors.background]
                : ['rgba(230,240,255,0.0)', colors.background]
            }
            locations={[0.42, 1]}
            pointerEvents="none"
            style={[styles.heroFade, { width }]}
          />
        </View>
      </BlurTargetView>

      <SafeAreaView style={styles.safeArea}>
        <OnboardingTopBar onBack={onBack} backIcon="chevron-back" blurTarget={backdropRef} />

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={{ height: spacerHeight }} />

          <View style={styles.headlineBlock}>
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              {t('onboardingPermissionsTitle')}
            </Text>
            <Text style={[typography.body, { color: colors.textSecondary, textAlign: 'center' }]}>
              {t('onboardingPermissionsSubtitle')}
            </Text>
          </View>

          <View style={styles.rowsList}>
            {rows.map((row) => (
              <GlassCard key={row.id} blurTarget={backdropRef} contentStyle={styles.rowCardInner}>
                <View style={[styles.rowIcon, { backgroundColor: colors.accentSoft }]}>
                  <Ionicons name={row.icon} size={21} color={colors.accent} />
                </View>

                <View style={styles.rowText}>
                  <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
                    {row.title}
                    {row.optionalTag ? (
                      <Text style={[styles.optionalTag, { color: colors.textSecondary }]}>
                        {' '}
                        {row.optionalTag}
                      </Text>
                    ) : null}
                  </Text>
                  <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>
                    {row.subtitle}
                  </Text>
                </View>

                <View style={styles.switchBox}>
                  <Switch
                    accessibilityLabel={row.title}
                    value={row.value}
                    onValueChange={row.onChange}
                    ios_backgroundColor="#CBD5E1"
                    trackColor={{ false: '#CBD5E1', true: colors.accent }}
                    thumbColor="#FFFFFF"
                  />
                </View>
              </GlassCard>
            ))}
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <PrimaryPillButton
            label={t('onboardingAllowContinue')}
            loading={isSubmitting}
            blurTarget={backdropRef}
            onPress={onAllowAndContinue}
          />
          <View style={styles.privacyNote}>
            <Ionicons name="lock-closed" size={14} color={colors.textSecondary} />
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              {t('onboardingPrivacyFooter')}
            </Text>
          </View>
        </View>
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
    left: 0,
  },
  heroFade: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    height: 105,
  },
  safeArea: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    gap: spacing.xs,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    gap: 14,
    paddingBottom: spacing.xs,
  },
  headlineBlock: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.xs,
  },
  title: {
    fontSize: 25,
    fontWeight: '800',
    lineHeight: 30,
    textAlign: 'center',
    letterSpacing: -0.4,
  },
  rowsList: {
    gap: 10,
  },
  rowCardInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 12,
  },
  rowIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 20,
  },
  optionalTag: {
    fontSize: 13.5,
    fontWeight: '400',
  },
  rowSubtitle: {
    fontSize: 12.5,
    fontWeight: '400',
    lineHeight: 17,
  },
  switchBox: {
    minWidth: layout.minTouchTarget,
    minHeight: layout.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    gap: 12,
  },
  privacyNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
});
