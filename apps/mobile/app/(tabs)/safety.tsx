import { Ionicons } from '@expo/vector-icons';
import { SUPPORTED_LOCALE_OPTIONS, type UpdateFrequencyTier } from '@metroai/domain';
import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AuthModal } from '../../src/components/AuthModal';
import { CityPickerModal } from '../../src/components/CityPickerModal';
import { GlassCard } from '../../src/components/GlassCard';
import { useCityCatalog } from '../../src/features/cities/useCityCatalog';
import { computeCommuterProgress } from '../../src/features/journey/route-helpers';
import { useResponsiveLayout } from '../../src/hooks/useResponsiveLayout';
import { useTranslation } from '../../src/hooks/useTranslation';
import {
  checkBiometricSupport,
  getSavedProfileSummary,
  loginWithBiometrics,
  setProfileBiometricsEnabled,
  type BiometricCapabilities,
} from '../../src/services/auth-service';
import {
  buildWeatherNotificationContent,
  dispatchLocalNotificationNow,
  fetchCityWeatherSnapshot,
  pickRandomCommuterJoke,
  requestOsNotificationPermission,
} from '../../src/services/notifications-service';
import { useSessionStore, type AppThemeMode } from '../../src/state/session-store';
import { useThemeColors } from '../../src/theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../../src/theme/tokens';

const FREQUENCY_TIERS: readonly {
  readonly id: UpdateFrequencyTier;
  readonly shortLabel: string;
}[] = [
  { id: 'battery_saver', shortLabel: '60s Saver' },
  { id: 'balanced', shortLabel: '30s Balanced' },
  { id: 'live_active', shortLabel: '15s Live' },
];

const THEME_MODES: readonly {
  readonly id: AppThemeMode;
  readonly label: string;
}[] = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'system', label: 'System' },
];

function maskContactForDisplay(contact: string): string {
  const trimmed = contact.trim();
  if (trimmed.includes('@')) {
    const [local, domain] = trimmed.split('@');
    const prefix = (local ?? '').slice(0, 2);
    return `${prefix}***@${domain ?? ''}`;
  }
  if (trimmed.length <= 4) return '****';
  return `${trimmed.slice(0, 2)}••••${trimmed.slice(-2)}`;
}

export default function ProfileAndSafetyScreen() {
  const colors = useThemeColors();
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

  const { locale, setLocale, locales, t } = useTranslation();
  const { cities } = useCityCatalog();
  const authUser = useSessionStore((s) => s.authUser);
  const setAuthUser = useSessionStore((s) => s.setAuthUser);
  const signOut = useSessionStore((s) => s.signOut);
  const selectedCityCode = useSessionStore((s) => s.selectedCityCode);
  const savedRoutes = useSessionStore((s) => s.savedRoutes);
  const selectRouteOption = useSessionStore((s) => s.selectRouteOption);
  const updateFrequencyTier = useSessionStore((s) => s.updateFrequencyTier);
  const setUpdateFrequencyTier = useSessionStore((s) => s.setUpdateFrequencyTier);
  const themeMode = useSessionStore((s) => s.themeMode);
  const setThemeMode = useSessionStore((s) => s.setThemeMode);
  const permissionState = useSessionStore((s) => s.locationPermissionState);
  const notificationsOptIn = useSessionStore((s) => s.notificationsOptIn);
  const setNotificationsOptIn = useSessionStore((s) => s.setNotificationsOptIn);
  const lastKnownCoords = useSessionStore((s) => s.lastKnownCoords);
  const hasCompletedOnboarding = useSessionStore((s) => s.hasCompletedOnboarding);
  const homeStation = useSessionStore((s) => s.homeStation);
  const officeStation = useSessionStore((s) => s.officeStation);
  const routesPlannedCount = useSessionStore((s) => s.routesPlannedCount);
  const journeysStartedCount = useSessionStore((s) => s.journeysStartedCount);
  const resetOnboarding = useSessionStore((s) => s.resetOnboarding);

  const [sharingActive, setSharingActive] = useState(false);
  const [cityPickerVisible, setCityPickerVisible] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | null>(null);
  const [bioCaps, setBioCaps] = useState<BiometricCapabilities | null>(null);
  const [hasSavedAccount, setHasSavedAccount] = useState(false);

  useEffect(() => {
    void checkBiometricSupport().then(setBioCaps);
    void getSavedProfileSummary().then((saved) => setHasSavedAccount(Boolean(saved)));
  }, [authUser]);

  const activeCityName =
    cities.find((c) => c.cityCode === selectedCityCode)?.displayName ?? selectedCityCode;

  const commuterStats = useMemo(
    () =>
      computeCommuterProgress({
        hasCompletedOnboarding,
        hasHomeStation: Boolean(homeStation),
        hasOfficeStation: Boolean(officeStation),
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

  const handleQuickBiometricUnlock = async () => {
    const res = await loginWithBiometrics();
    if (!res.ok) {
      Alert.alert('Biometric Unlock', res.message);
      return;
    }
    setAuthUser(res.profile);
  };

  const handleToggleBiometrics = async (next: boolean) => {
    const res = await setProfileBiometricsEnabled(next);
    if (!res.ok) {
      Alert.alert('Biometric Security', res.message);
      return;
    }
    setAuthUser(res.profile);
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <BlurTargetView ref={backdropRef} style={fullScreenFrame}>
        <LinearGradient
          colors={['#E0ECFF', colors.background, '#E8F0FE']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={fullScreenFrame}
        />
      </BlurTargetView>

      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <ScrollView
          contentContainerStyle={[
            styles.content,
            {
              paddingHorizontal: metrics.horizontalPadding,
              paddingBottom: metrics.tabBarClearance,
              gap: metrics.sectionGap + 2,
            },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* GLASS HEADER */}
          <View style={styles.topHeaderRow}>
            <View>
              <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
                {t('tabMore')}
              </Text>
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                Account, Biometrics & Preferences
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/benefits')}
              style={styles.xpBadgeWrap}
            >
              <GlassCard
                isInteractive
                blurTarget={backdropRef}
                style={styles.xpPillOuter}
                contentStyle={styles.xpPillInner}
              >
                <Ionicons name="flame" size={14} color="#EA580C" />
                <Text style={[styles.xpText, { color: colors.textPrimary }]}>
                  Lv.{commuterStats.level} · {commuterStats.xp} XP
                </Text>
              </GlassCard>
            </Pressable>
          </View>

          {/* FROSTED GLASS HERO PROFILE CARD */}
          <GlassCard
            blurTarget={backdropRef}
            accentBottomColor={authUser ? '#16A34A' : colors.accent}
            contentStyle={styles.heroCard}
          >
            <View style={styles.heroTopRow}>
              <LinearGradient
                colors={authUser ? ['#1D4ED8', '#0EA5E9'] : ['#64748B', '#94A3B8']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.avatarRing}
              >
                {authUser ? (
                  <Text style={styles.avatarInitial}>
                    {authUser.fullName.trim().charAt(0).toUpperCase()}
                  </Text>
                ) : (
                  <Ionicons name="person" size={24} color="#FFFFFF" />
                )}
              </LinearGradient>

              <View style={styles.heroMetaCol}>
                <Text numberOfLines={1} style={[styles.heroName, { color: colors.textPrimary }]}>
                  {authUser ? authUser.fullName : 'Guest Commuter'}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[typography.caption, { color: colors.textSecondary }]}
                >
                  {authUser
                    ? `${maskContactForDisplay(authUser.contact)} · Secure Enclave`
                    : 'Login or Register to sync saved routes & locks'}
                </Text>
              </View>

              {authUser ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void signOut()}
                  style={[styles.logoutChip, { backgroundColor: colors.dangerBg }]}
                >
                  <Text
                    style={[typography.caption, { color: colors.dangerText, fontWeight: '800' }]}
                  >
                    Logout
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {!authUser ? (
              <>
                <View style={styles.authBtnRow}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setAuthModalMode('login')}
                    style={[styles.primaryGlassBtn, { backgroundColor: colors.accent }]}
                  >
                    <Ionicons name="log-in-outline" size={17} color="#FFFFFF" />
                    <Text style={styles.primaryGlassBtnText}>Login</Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setAuthModalMode('register')}
                    style={[
                      styles.secondaryGlassBtn,
                      { borderColor: colors.accent, backgroundColor: colors.chipSurface },
                    ]}
                  >
                    <Ionicons name="person-add-outline" size={16} color={colors.accent} />
                    <Text style={[styles.secondaryGlassBtnText, { color: colors.accent }]}>
                      Register
                    </Text>
                  </Pressable>
                </View>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => void handleQuickBiometricUnlock()}
                  style={[
                    styles.biometricGlassRow,
                    { borderColor: colors.border, backgroundColor: colors.chipSurface },
                  ]}
                >
                  <View style={[styles.rowIconBadge, { backgroundColor: colors.accentSoft }]}>
                    <Ionicons
                      name={bioCaps?.hasFace ? 'scan-outline' : 'finger-print'}
                      size={17}
                      color={colors.accent}
                    />
                  </View>
                  <View style={styles.rowTextCol}>
                    <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
                      {hasSavedAccount
                        ? `Unlock with ${bioCaps?.label ?? 'Face ID & Fingerprint'}`
                        : 'Face Auth & Fingerprint Login'}
                    </Text>
                    <Text style={[typography.caption, { color: colors.textSecondary }]}>
                      {bioCaps?.supported && bioCaps.enrolled
                        ? `${bioCaps.label} ready on device`
                        : 'Enroll Face ID / Fingerprint in phone Settings'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
                </Pressable>
              </>
            ) : (
              <View style={[styles.signedBioRow, { borderTopColor: colors.border }]}>
                <View style={[styles.rowIconBadge, { backgroundColor: colors.verifiedBg }]}>
                  <Ionicons
                    name={bioCaps?.hasFace ? 'scan-outline' : 'finger-print'}
                    size={17}
                    color={colors.verifiedText}
                  />
                </View>
                <View style={styles.rowTextCol}>
                  <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
                    Face ID & Fingerprint Lock
                  </Text>
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>
                    {bioCaps?.supported
                      ? `${bioCaps.label} (${bioCaps.enrolled ? 'Enrolled' : 'Not enrolled'})`
                      : 'Biometric hardware unavailable'}
                  </Text>
                </View>
                <Switch
                  value={authUser.biometricEnabled}
                  onValueChange={(next) => void handleToggleBiometrics(next)}
                  trackColor={{ false: '#CBD5E1', true: colors.accent }}
                />
              </View>
            )}
          </GlassCard>

          {/* GROUP 1: METRO NETWORK & COMMUTES */}
          <Text style={[styles.sectionKicker, { color: colors.textSecondary }]}>
            METRO & TRAVEL
          </Text>
          <GlassCard blurTarget={backdropRef} contentStyle={styles.groupInner}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setCityPickerVisible(true)}
              style={styles.settingRow}
            >
              <View style={[styles.rowIconBadge, { backgroundColor: '#DBEAFE' }]}>
                <Ionicons name="location" size={17} color="#1D4ED8" />
              </View>
              <View style={styles.rowTextCol}>
                <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>Metro City</Text>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  {activeCityName}
                </Text>
              </View>
              <Text style={[styles.rowActionTag, { color: colors.accent }]}>Switch</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
            </Pressable>

            <View style={[styles.rowDivider, { backgroundColor: colors.border }]} />

            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/benefits')}
              style={styles.settingRow}
            >
              <View style={[styles.rowIconBadge, { backgroundColor: '#FEF3C7' }]}>
                <Ionicons name="ribbon" size={17} color="#B45309" />
              </View>
              <View style={styles.rowTextCol}>
                <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>Metro Passport</Text>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  {commuterStats.title} · {routesPlannedCount} planned
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
            </Pressable>

            {savedRoutes.length > 0 ? (
              <>
                <View style={[styles.rowDivider, { backgroundColor: colors.border }]} />
                {savedRoutes.slice(0, 3).map((route, idx) => {
                  const first = route.legs[0];
                  const last = route.legs[route.legs.length - 1];
                  return (
                    <Pressable
                      key={route.routeId}
                      accessibilityRole="button"
                      onPress={() => {
                        selectRouteOption(route);
                        router.push('/route-details');
                      }}
                      style={[
                        styles.settingRow,
                        idx > 0
                          ? {
                              borderTopWidth: StyleSheet.hairlineWidth,
                              borderTopColor: colors.border,
                            }
                          : undefined,
                      ]}
                    >
                      <View style={[styles.rowIconBadge, { backgroundColor: '#EDE9FE' }]}>
                        <Ionicons name="bookmark" size={16} color="#6D28D9" />
                      </View>
                      <View style={styles.rowTextCol}>
                        <Text
                          numberOfLines={1}
                          style={[styles.rowTitle, { color: colors.textPrimary }]}
                        >
                          {first?.fromStationName ?? ''} → {last?.toStationName ?? ''}
                        </Text>
                        <Text style={[typography.caption, { color: colors.textSecondary }]}>
                          {route.totalEstimatedMinutes} min · {route.interchangeCount} changes
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
                    </Pressable>
                  );
                })}
              </>
            ) : null}
          </GlassCard>

          {/* GROUP 2: SAFETY & PERMISSIONS */}
          <Text style={[styles.sectionKicker, { color: colors.textSecondary }]}>
            SAFETY & PRIVACY
          </Text>
          <GlassCard blurTarget={backdropRef} contentStyle={styles.groupInner}>
            <View style={styles.settingRow}>
              <View style={[styles.rowIconBadge, { backgroundColor: '#DCFCE7' }]}>
                <Ionicons name="shield-checkmark" size={17} color="#15803D" />
              </View>
              <View style={styles.rowTextCol}>
                <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
                  Trip Location Sharing
                </Text>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  {sharingActive ? 'Active · User-controlled' : 'Off · Never stores trails'}
                </Text>
              </View>
              <Switch
                value={sharingActive}
                onValueChange={setSharingActive}
                trackColor={{ false: '#CBD5E1', true: colors.accent }}
              />
            </View>

            <View style={[styles.rowDivider, { backgroundColor: colors.border }]} />

            <View style={styles.settingRow}>
              <View style={[styles.rowIconBadge, { backgroundColor: '#DBEAFE' }]}>
                <Ionicons name="notifications" size={17} color="#1D4ED8" />
              </View>
              <View style={styles.rowTextCol}>
                <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
                  Live Trip, Weather & Fun Alerts
                </Text>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  {notificationsOptIn
                    ? 'On · Ongoing speed, distance, weather & jokes'
                    : 'Off · Enable for live train & weather alerts'}
                </Text>
              </View>
              <Switch
                value={notificationsOptIn}
                onValueChange={(next) => {
                  if (!next) {
                    setNotificationsOptIn(false);
                    return;
                  }
                  void requestOsNotificationPermission().then((granted) => {
                    setNotificationsOptIn(granted);
                    if (!granted) {
                      Alert.alert(
                        'Notifications Permission',
                        'Allow notifications in device settings to receive live train speed, distance, and weather alerts.',
                      );
                    }
                  });
                }}
                trackColor={{ false: '#CBD5E1', true: colors.accent }}
              />
            </View>

            {notificationsOptIn ? (
              <View style={styles.notifActionsRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void (async () => {
                      const granted = await requestOsNotificationPermission();
                      if (!granted) return;
                      const city = cities.find((c) => c.cityCode === selectedCityCode);
                      const pt = lastKnownCoords
                        ? { lat: lastKnownCoords.lat, lng: lastKnownCoords.lng }
                        : (city?.center ?? { lat: 28.6139, lng: 77.209 });
                      const weather = await fetchCityWeatherSnapshot(pt);
                      const payload = buildWeatherNotificationContent({
                        cityName: activeCityName,
                        weather,
                        locale,
                      });
                      if (payload) {
                        await dispatchLocalNotificationNow(payload);
                      }
                    })();
                  }}
                  style={[styles.notifTestChip, { borderColor: colors.border }]}
                >
                  <Ionicons name="partly-sunny-outline" size={14} color={colors.accent} />
                  <Text
                    style={[typography.caption, { color: colors.textPrimary, fontWeight: '700' }]}
                  >
                    Weather Alert
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void (async () => {
                      const granted = await requestOsNotificationPermission();
                      if (!granted) return;
                      await dispatchLocalNotificationNow(pickRandomCommuterJoke(locale));
                    })();
                  }}
                  style={[styles.notifTestChip, { borderColor: colors.border }]}
                >
                  <Ionicons name="happy-outline" size={14} color={colors.accent} />
                  <Text
                    style={[typography.caption, { color: colors.textPrimary, fontWeight: '700' }]}
                  >
                    Random Joke
                  </Text>
                </Pressable>
              </View>
            ) : null}

            <View style={[styles.rowDivider, { backgroundColor: colors.border }]} />

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                resetOnboarding();
                router.replace('/onboarding');
              }}
              style={styles.settingRow}
            >
              <View style={[styles.rowIconBadge, { backgroundColor: '#CFFAFE' }]}>
                <Ionicons name="options" size={17} color="#0E7490" />
              </View>
              <View style={styles.rowTextCol}>
                <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>
                  Permissions & Onboarding
                </Text>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  Location: {permissionState}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
            </Pressable>
          </GlassCard>

          {/* GROUP 3: LANGUAGE & LIVE REFRESH */}
          <Text style={[styles.sectionKicker, { color: colors.textSecondary }]}>PREFERENCES</Text>
          <GlassCard blurTarget={backdropRef} contentStyle={styles.prefCardInner}>
            <Text style={[styles.prefLabel, { color: colors.textPrimary }]}>App Language</Text>
            <View style={styles.optionWrap}>
              {(locales.length > 0 ? locales : SUPPORTED_LOCALE_OPTIONS).map((opt) => {
                const active = locale === opt.code;
                return (
                  <Pressable
                    key={opt.code}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setLocale(opt.code)}
                    style={[
                      styles.langChip,
                      {
                        backgroundColor: active ? colors.accent : colors.chipSurface,
                        borderColor: active ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        typography.caption,
                        { color: active ? '#FFFFFF' : colors.textPrimary, fontWeight: '700' },
                      ]}
                    >
                      {opt.nativeLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View
              style={[styles.rowDivider, { backgroundColor: colors.border, marginVertical: 4 }]}
            />

            <Text style={[styles.prefLabel, { color: colors.textPrimary }]}>Appearance</Text>
            <View style={[styles.freqSegmentTrack, { borderColor: colors.border }]}>
              {THEME_MODES.map((item) => {
                const active = themeMode === item.id;
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setThemeMode(item.id)}
                    style={[
                      styles.freqSegmentBtn,
                      active ? { backgroundColor: colors.surface } : undefined,
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.freqSegmentText,
                        { color: active ? colors.accent : colors.textSecondary },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View
              style={[styles.rowDivider, { backgroundColor: colors.border, marginVertical: 4 }]}
            />

            <Text style={[styles.prefLabel, { color: colors.textPrimary }]}>
              Live Polling Frequency
            </Text>
            <View style={[styles.freqSegmentTrack, { borderColor: colors.border }]}>
              {FREQUENCY_TIERS.map((tier) => {
                const active = updateFrequencyTier === tier.id;
                return (
                  <Pressable
                    key={tier.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setUpdateFrequencyTier(tier.id)}
                    style={[
                      styles.freqSegmentBtn,
                      active ? { backgroundColor: colors.surface } : undefined,
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.freqSegmentText,
                        { color: active ? colors.accent : colors.textSecondary },
                      ]}
                    >
                      {tier.shortLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </GlassCard>
        </ScrollView>
      </SafeAreaView>

      <CityPickerModal visible={cityPickerVisible} onClose={() => setCityPickerVisible(false)} />

      <AuthModal
        visible={authModalMode !== null}
        initialMode={authModalMode ?? 'login'}
        onSuccess={(profile) => setAuthUser(profile)}
        onClose={() => setAuthModalMode(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safeArea: { flex: 1 },
  content: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  topHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  xpBadgeWrap: {
    flexShrink: 0,
  },
  xpPillOuter: {
    borderRadius: radii.pill,
  },
  xpPillInner: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  xpText: {
    fontSize: 12,
    fontWeight: '800',
  },
  heroCard: {
    padding: spacing.md,
    gap: spacing.sm + 4,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
  },
  avatarRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '800',
  },
  heroMetaCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  heroName: {
    fontSize: 17.5,
    fontWeight: '800',
  },
  logoutChip: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
    justifyContent: 'center',
  },
  authBtnRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  primaryGlassBtn: {
    flex: 1,
    flexBasis: 0,
    minHeight: 44,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryGlassBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryGlassBtn: {
    flex: 1,
    flexBasis: 0,
    minHeight: 44,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryGlassBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  biometricGlassRow: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  signedBioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sectionKicker: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginBottom: -4,
    marginLeft: 4,
  },
  groupInner: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  settingRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingVertical: 8,
  },
  rowIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  rowTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  rowActionTag: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 46,
  },
  notifActionsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingLeft: 46,
    paddingBottom: 10,
  },
  notifTestChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: 'rgba(255,255,255,0.65)',
  },
  prefCardInner: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  prefLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  optionWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  langChip: {
    minHeight: layout.minTouchTarget - 6,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  freqSegmentTrack: {
    flexDirection: 'row',
    borderRadius: radii.pill,
    borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.52)',
    padding: 3,
    gap: 3,
  },
  freqSegmentBtn: {
    flex: 1,
    flexBasis: 0,
    minHeight: 36,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  freqSegmentText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
