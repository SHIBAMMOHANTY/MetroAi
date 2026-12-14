import { Ionicons } from '@expo/vector-icons';
import type { NearbyStationResultDto } from '@metroai/contracts';
import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Alert, FlatList, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import homeMetroHero from '../../assets/images/home-metro-hero.jpg';
import promoTrophyBanner from '../../assets/images/promo-trophy-banner.jpg';
import { AqiDetailModal } from '../../src/components/AqiDetailModal';
import { CityPickerModal } from '../../src/components/CityPickerModal';
import { GlassCard } from '../../src/components/GlassCard';
import { MetroAiLogoBadge } from '../../src/components/MetroAiLogo';
import { ProvenanceBadge } from '../../src/components/ProvenanceBadge';
import { ShortcutStationModal } from '../../src/components/ShortcutStationModal';
import { StateView } from '../../src/components/StateView';
import { StationScheduleModal } from '../../src/components/StationScheduleModal';
import {
  getAqiBadgeColors,
  useCityAirQuality,
} from '../../src/features/air-quality/useCityAirQuality';
import { useCityCatalog } from '../../src/features/cities/useCityCatalog';
import {
  computeCommuterProgress,
  evaluateMetroServiceStatus,
  formatDistanceCompact,
  getGreetingKeyForHour,
} from '../../src/features/journey/route-helpers';
import { useNearbyStations } from '../../src/features/nearby/useNearbyStations';
import { useAdaptivePolling } from '../../src/hooks/useAdaptivePolling';
import { useResponsiveLayout } from '../../src/hooks/useResponsiveLayout';
import { useTranslation } from '../../src/hooks/useTranslation';
import { ApiClientError, getDefaultApiBaseUrl } from '../../src/services/api-client';
import { detectCurrentMetroCity } from '../../src/services/permissions-adapter';
import { useSessionStore } from '../../src/state/session-store';
import { useIsDarkMode, useThemeColors } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';

export default function HomeScreen() {
  const colors = useThemeColors();
  const isDark = useIsDarkMode();
  const router = useRouter();
  const { t, frequencyLabel } = useTranslation();
  const metrics = useResponsiveLayout();
  const backdropRef = useRef<ComponentRef<typeof View> | null>(null);
  const fullScreenFrame = {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    width: metrics.width,
    height: metrics.height,
  };
  const heroHeight = metrics.isCompactHeight ? 248 : 272;

  const cityCode = useSessionStore((s) => s.selectedCityCode);
  const hasManualCitySelection = useSessionStore((s) => s.hasManualCitySelection);
  const setSelectedCityCode = useSessionStore((s) => s.setSelectedCityCode);
  const requireStepFree = useSessionStore((s) => s.requireStepFree);
  const homeStation = useSessionStore((s) => s.homeStation);
  const officeStation = useSessionStore((s) => s.officeStation);
  const setHomeStation = useSessionStore((s) => s.setHomeStation);
  const setOfficeStation = useSessionStore((s) => s.setOfficeStation);
  const setPlanStations = useSessionStore((s) => s.setPlanStations);
  const selectedRouteOption = useSessionStore((s) => s.selectedRouteOption);
  const selectRouteOption = useSessionStore((s) => s.selectRouteOption);
  const hasCompletedOnboarding = useSessionStore((s) => s.hasCompletedOnboarding);
  const routesPlannedCount = useSessionStore((s) => s.routesPlannedCount);
  const savedRoutes = useSessionStore((s) => s.savedRoutes);
  const journeysStartedCount = useSessionStore((s) => s.journeysStartedCount);
  const activeJourneyOption = useSessionStore((s) => s.activeJourneyOption);

  const { cities } = useCityCatalog();
  const activeCity = cities.find((c) => c.cityCode === cityCode);
  const cityLabel = activeCity?.displayName ?? cityCode;

  const commuterStats = useMemo(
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

  const lastKnownCoords = useSessionStore((s) => s.lastKnownCoords);
  const setLastKnownCoords = useSessionStore((s) => s.setLastKnownCoords);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(() =>
    lastKnownCoords ? { lat: lastKnownCoords.lat, lng: lastKnownCoords.lng } : null,
  );
  const [cityPickerVisible, setCityPickerVisible] = useState(false);
  const [aqiModalVisible, setAqiModalVisible] = useState(false);
  const [shortcutKind, setShortcutKind] = useState<'home' | 'office' | null>(null);
  const [scheduleStation, setScheduleStation] = useState<NearbyStationResultDto['station'] | null>(
    null,
  );
  const [showAllNearby, setShowAllNearby] = useState(false);
  const polling = useAdaptivePolling(false);

  const aqiQuery = useCityAirQuality({
    cityCode,
    coords,
    cityCenter: activeCity?.center ?? null,
  });
  const aqiData = aqiQuery.data;
  const aqiPalette = getAqiBadgeColors(aqiData?.band ?? 'unavailable');
  const [clockBucket, setClockBucket] = useState(() => Math.floor(Date.now() / 60_000));
  useEffect(() => {
    const timer = setInterval(() => {
      setClockBucket(Math.floor(Date.now() / 60_000));
    }, 60_000);
    return () => clearInterval(timer);
  }, []);
  const homeMetroStatus = useMemo(
    () => evaluateMetroServiceStatus({ now: new Date(clockBucket * 60_000) }),
    [clockBucket],
  );

  const loadCurrentLocation = async (requestIfNeeded: boolean) => {
    const detected = await detectCurrentMetroCity({ requestIfNeeded, cities });
    if (detected.status === 'detected') {
      setCoords(detected.coords);
      setLastKnownCoords({
        lat: detected.coords.lat,
        lng: detected.coords.lng,
        speedMps: null,
        updatedAt: Date.now(),
      });
      if (!hasManualCitySelection) {
        setSelectedCityCode(detected.cityCode, false);
      }
    }
  };

  useEffect(() => {
    const fresh = lastKnownCoords !== null && Date.now() - lastKnownCoords.updatedAt < 45_000;
    if (!fresh) {
      void loadCurrentLocation(false);
    }
  }, []);

  const query = useNearbyStations({
    cityCode,
    lat: coords?.lat ?? null,
    lng: coords?.lng ?? null,
    stepFreeOnly: requireStepFree,
    refetchInterval: polling.refetchInterval,
  });

  const visibleStations = useMemo(() => {
    const list = query.data ?? [];
    return showAllNearby ? list : list.slice(0, 2);
  }, [query.data, showAllNearby]);

  const greetingText = t(getGreetingKeyForHour(new Date().getHours()));

  const openPlanWithDestination = (toStationId: string) => {
    const nearestStationId = query.data?.[0]?.station.stationId ?? '';
    setPlanStations(nearestStationId, toStationId);
    router.push('/(tabs)/plan');
  };

  const renderStationCard = ({ item, index }: { item: NearbyStationResultDto; index: number }) => (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        setPlanStations(item.station.stationId, officeStation?.stationId ?? '');
        router.push('/(tabs)/plan');
      }}
    >
      <GlassCard
        isInteractive
        blurTarget={backdropRef}
        accentBottomColor={index === 0 ? '#16A34A' : '#2563EB'}
        contentStyle={styles.stationCardInner}
      >
        <View style={[styles.stationIconBox, { backgroundColor: colors.accentSoft }]}>
          <Ionicons name="subway-outline" size={18} color={colors.accent} />
        </View>

        <View style={styles.stationBody}>
          <Text numberOfLines={1} style={[styles.stationName, { color: colors.textPrimary }]}>
            {item.station.name}
          </Text>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {formatDistanceCompact(item.distanceMeters)}
            {item.walkingMinutesEstimate.value !== null
              ? ` · ${item.walkingMinutesEstimate.value} min walk`
              : ''}
          </Text>
          <View style={styles.stationMetaRow}>
            <ProvenanceBadge provenance={item.walkingMinutesEstimate.provenance} />
          </View>
        </View>

        <View style={styles.stationRight}>
          {index === 0 ? (
            <View style={[styles.nearestBadge, { backgroundColor: colors.verifiedBg }]}>
              <Text style={[styles.nearestBadgeText, { color: colors.verifiedText }]}>
                {t('homeNearestBadge')}
              </Text>
            </View>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`View platform schedule at ${item.station.name}`}
            hitSlop={8}
            onPress={(e) => {
              e.stopPropagation();
              setScheduleStation(item.station);
            }}
            style={[styles.scheduleChipBtn, { backgroundColor: colors.accentSoft }]}
          >
            <Ionicons name="time-outline" size={12} color={colors.accent} />
            <Text style={[styles.scheduleChipText, { color: colors.accent }]}>Trains</Text>
          </Pressable>
          <Ionicons name="chevron-forward" size={17} color={colors.textSecondary} />
        </View>
      </GlassCard>
    </Pressable>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <BlurTargetView ref={backdropRef} style={fullScreenFrame}>
        <LinearGradient
          colors={[colors.backgroundSoft, colors.background, colors.backgroundSoft]}
          style={fullScreenFrame}
        />

        <View style={[styles.heroBackdropBox, { width: metrics.width, height: heroHeight }]}>
          <Image
            source={homeMetroHero}
            accessibilityLabel="Elevated metro train skyline"
            resizeMode="cover"
            style={{ width: metrics.width, height: heroHeight }}
          />
          <LinearGradient
            colors={
              isDark
                ? ['rgba(11,17,26,0.52)', 'rgba(11,17,26,0.18)', colors.background]
                : ['rgba(236,243,255,0.62)', 'rgba(244,247,252,0.28)', colors.background]
            }
            locations={[0, 0.55, 1]}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          />
        </View>
      </BlurTargetView>

      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <FlatList
          data={visibleStations}
          keyExtractor={(item) => item.station.stationId}
          renderItem={renderStationCard}
          contentContainerStyle={{
            paddingHorizontal: metrics.horizontalPadding,
            paddingTop: spacing.xs,
            paddingBottom: metrics.tabBarClearance,
            gap: metrics.sectionGap,
          }}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <View style={{ gap: metrics.sectionGap, marginBottom: 2 }}>
              <View style={styles.topHeader}>
                <View style={styles.brandRow}>
                  <MetroAiLogoBadge size={34} />
                  <Text style={[styles.brandName, { color: colors.textPrimary }]}>MetroAI</Text>
                </View>

                <View style={styles.topRightActions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${t('activeCityLabel')}: ${cityLabel}`}
                    onPress={() => setCityPickerVisible(true)}
                  >
                    <GlassCard
                      isInteractive
                      blurTarget={backdropRef}
                      style={styles.cityChipOuter}
                      contentStyle={styles.cityChipInner}
                    >
                      <Ionicons name="location" size={13} color={colors.accent} />
                      <Text
                        numberOfLines={1}
                        style={[styles.cityChipText, { color: colors.textPrimary }]}
                      >
                        {cityLabel}
                      </Text>
                      <Ionicons name="chevron-down" size={12} color={colors.textSecondary} />
                    </GlassCard>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Notifications and update frequency"
                    onPress={() => router.push('/(tabs)/safety')}
                  >
                    <GlassCard
                      isInteractive
                      blurTarget={backdropRef}
                      style={styles.circlePillOuter}
                      contentStyle={styles.circlePillInner}
                    >
                      <Ionicons name="notifications-outline" size={18} color={colors.textPrimary} />
                      {activeJourneyOption ? <View style={styles.notifDot} /> : null}
                    </GlassCard>
                  </Pressable>
                </View>
              </View>

              <View style={styles.heroGreetingBlock}>
                <Text
                  style={[
                    styles.greetingTitle,
                    {
                      color: colors.textPrimary,
                      fontSize: metrics.isCompactWidth ? 22 : 25,
                    },
                  ]}
                >
                  {greetingText}! 👋
                </Text>
                <Text style={[typography.body, { color: colors.textSecondary, fontSize: 13.5 }]}>
                  {t('homeHeaderSubtitle')}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push('/(tabs)/plan')}
                  style={[
                    styles.homeServiceChip,
                    {
                      backgroundColor:
                        homeMetroStatus.state === 'closed'
                          ? colors.dangerBg
                          : homeMetroStatus.state === 'closing_soon'
                            ? '#FEF3C7'
                            : colors.verifiedBg,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.homeServiceDot,
                      {
                        backgroundColor:
                          homeMetroStatus.state === 'closed'
                            ? '#DC2626'
                            : homeMetroStatus.state === 'closing_soon'
                              ? '#D97706'
                              : '#16A34A',
                      },
                    ]}
                  />
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.homeServiceText,
                      {
                        color:
                          homeMetroStatus.state === 'closed'
                            ? colors.dangerText
                            : homeMetroStatus.state === 'closing_soon'
                              ? '#B45309'
                              : colors.verifiedText,
                      },
                    ]}
                  >
                    {homeMetroStatus.state === 'closed'
                      ? `Metro Closed · Starts ${homeMetroStatus.firstTrain12h} (${homeMetroStatus.countdownLabel.replace('Starts ', '')})`
                      : `${homeMetroStatus.badgeLabel} · ${homeMetroStatus.countdownLabel}`}
                  </Text>
                </Pressable>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('homeSearchPlaceholder')}
                onPress={() => router.push('/(tabs)/plan')}
              >
                <GlassCard isInteractive blurTarget={backdropRef} contentStyle={styles.searchInner}>
                  <Ionicons name="search" size={18} color={colors.textPrimary} />
                  <Text
                    numberOfLines={1}
                    style={[styles.searchPlaceholder, { color: colors.textSecondary }]}
                  >
                    {t('homeSearchPlaceholder')}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Voice assistant"
                    hitSlop={8}
                    onPress={() =>
                      Alert.alert(
                        'Voice Search',
                        'Hindi/English voice input requires a native microphone permission in a development build. Opening route planner now.',
                        [{ text: 'OK', onPress: () => router.push('/(tabs)/plan') }],
                      )
                    }
                    style={[styles.micBtn, { backgroundColor: colors.accentSoft }]}
                  >
                    <Ionicons name="mic" size={16} color={colors.accent} />
                  </Pressable>
                </GlassCard>
              </Pressable>

              <View style={styles.utilityStripRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Air quality details"
                  style={styles.utilityFlex}
                  onPress={() => setAqiModalVisible(true)}
                >
                  <GlassCard
                    isInteractive
                    blurTarget={backdropRef}
                    accentBottomColor={aqiPalette.accent}
                    style={styles.utilityCardOuter}
                    contentStyle={styles.utilityCardInner}
                  >
                    <View style={[styles.aqiDot, { backgroundColor: aqiPalette.accent }]} />
                    <Ionicons name="leaf" size={14} color={aqiPalette.accent} />
                    <Text
                      numberOfLines={1}
                      style={[styles.aqiPillText, { color: colors.textPrimary }]}
                    >
                      {aqiQuery.isLoading
                        ? 'Checking AQI...'
                        : aqiData && aqiData.aqi !== null
                          ? `AQI ${aqiData.aqi} · ${aqiData.label}`
                          : 'AQI Unavailable'}
                    </Text>
                  </GlassCard>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Inside metro find GPS location"
                  style={styles.utilityFlex}
                  onPress={() => {
                    void loadCurrentLocation(true);
                    void query.refetch();
                    const topHit = query.data?.[0];
                    if (topHit) {
                      setPlanStations(topHit.station.stationId, officeStation?.stationId ?? '');
                    }
                  }}
                >
                  <GlassCard
                    isInteractive
                    blurTarget={backdropRef}
                    accentBottomColor={colors.accent}
                    style={styles.utilityCardOuter}
                    contentStyle={styles.utilityCardInner}
                  >
                    <Ionicons name="locate" size={14} color={colors.accent} />
                    <Text
                      numberOfLines={1}
                      style={[styles.aqiPillText, { color: colors.textPrimary }]}
                    >
                      {query.data?.[0]
                        ? `GPS: ${query.data[0].station.name}`
                        : 'Inside Metro · GPS'}
                    </Text>
                  </GlassCard>
                </Pressable>
              </View>

              <View style={styles.passportPillRow}>
                <Pressable
                  accessibilityRole="button"
                  style={styles.shortcutFlex}
                  onPress={() => router.push('/benefits')}
                >
                  <GlassCard
                    isInteractive
                    blurTarget={backdropRef}
                    accentBottomColor="#F97316"
                    contentStyle={styles.gamifiedPillInner}
                  >
                    <View style={[styles.gamifiedIcon, { backgroundColor: '#FFEDD5' }]}>
                      <Ionicons name="flame" size={17} color="#EA580C" />
                    </View>
                    <View style={styles.gamifiedTextCol}>
                      <Text
                        numberOfLines={1}
                        style={[styles.gamifiedMeta, { color: colors.textSecondary }]}
                      >
                        Metro Passport
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[styles.gamifiedValue, { color: colors.textPrimary }]}
                      >
                        Lv.{commuterStats.level} · {commuterStats.xp} XP
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={14} color={colors.textSecondary} />
                  </GlassCard>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  style={styles.shortcutFlex}
                  onPress={() => router.push('/benefits')}
                >
                  <GlassCard
                    isInteractive
                    blurTarget={backdropRef}
                    accentBottomColor="#2563EB"
                    contentStyle={styles.gamifiedPillInner}
                  >
                    <View style={[styles.gamifiedIcon, { backgroundColor: colors.accentSoft }]}>
                      <Ionicons name="gift" size={17} color={colors.accent} />
                    </View>
                    <View style={styles.gamifiedTextCol}>
                      <Text
                        numberOfLines={1}
                        style={[styles.gamifiedMeta, { color: colors.textSecondary }]}
                      >
                        Next Milestone
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[styles.gamifiedValue, { color: colors.textPrimary }]}
                      >
                        {commuterStats.title}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={14} color={colors.textSecondary} />
                  </GlassCard>
                </Pressable>
              </View>

              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                  Quick Access
                </Text>
                <Pressable accessibilityRole="button" onPress={() => router.push('/benefits')}>
                  <Text style={[typography.caption, { color: colors.accent, fontWeight: '700' }]}>
                    Passport →
                  </Text>
                </Pressable>
              </View>

              <View style={styles.quickGrid}>
                <Pressable
                  accessibilityRole="button"
                  style={styles.quickTileFlex}
                  onPress={() =>
                    homeStation
                      ? openPlanWithDestination(homeStation.stationId)
                      : setShortcutKind('home')
                  }
                  onLongPress={() => setShortcutKind('home')}
                >
                  <GlassCard
                    isInteractive
                    blurTarget={backdropRef}
                    accentBottomColor="#2563EB"
                    contentStyle={styles.quickTileInner}
                  >
                    <View style={[styles.quickIconBox, { backgroundColor: colors.accentSoft }]}>
                      <Ionicons name="home" size={18} color={colors.accent} />
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[styles.quickLabel, { color: colors.textPrimary }]}
                    >
                      {homeStation ? homeStation.label : t('homeShortcutHome')}
                    </Text>
                  </GlassCard>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  style={styles.quickTileFlex}
                  onPress={() =>
                    officeStation
                      ? openPlanWithDestination(officeStation.stationId)
                      : setShortcutKind('office')
                  }
                  onLongPress={() => setShortcutKind('office')}
                >
                  <GlassCard
                    isInteractive
                    blurTarget={backdropRef}
                    accentBottomColor="#1D4ED8"
                    contentStyle={styles.quickTileInner}
                  >
                    <View style={[styles.quickIconBox, { backgroundColor: colors.accentSoft }]}>
                      <Ionicons name="briefcase" size={18} color={colors.accent} />
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[styles.quickLabel, { color: colors.textPrimary }]}
                    >
                      {officeStation ? officeStation.label : t('homeShortcutOffice')}
                    </Text>
                  </GlassCard>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  style={styles.quickTileFlex}
                  onPress={() => {
                    if (savedRoutes[0]) {
                      selectRouteOption(savedRoutes[0]);
                      router.push('/route-details');
                    } else {
                      router.push('/(tabs)/safety');
                    }
                  }}
                >
                  <GlassCard
                    isInteractive
                    blurTarget={backdropRef}
                    accentBottomColor="#F59E0B"
                    contentStyle={styles.quickTileInner}
                  >
                    <View style={[styles.quickIconBox, { backgroundColor: '#FEF3C7' }]}>
                      <Ionicons name="star" size={18} color="#D97706" />
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[styles.quickLabel, { color: colors.textPrimary }]}
                    >
                      Favorites
                    </Text>
                  </GlassCard>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  style={styles.quickTileFlex}
                  onPress={() => {
                    if (selectedRouteOption) {
                      router.push('/route-details');
                    } else {
                      router.push('/(tabs)/plan');
                    }
                  }}
                >
                  <GlassCard
                    isInteractive
                    blurTarget={backdropRef}
                    accentBottomColor="#0284C7"
                    contentStyle={styles.quickTileInner}
                  >
                    <View style={[styles.quickIconBox, { backgroundColor: '#E0F2FE' }]}>
                      <Ionicons name="time" size={18} color="#0284C7" />
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[styles.quickLabel, { color: colors.textPrimary }]}
                    >
                      Recent
                    </Text>
                  </GlassCard>
                </Pressable>
              </View>

              <Pressable accessibilityRole="button" onPress={() => router.push('/(tabs)/plan')}>
                <View style={styles.promoCard}>
                  <Image
                    source={promoTrophyBanner}
                    resizeMode="cover"
                    style={StyleSheet.absoluteFill}
                  />
                  <LinearGradient
                    colors={[
                      'rgba(18, 72, 204, 0.92)',
                      'rgba(29, 88, 224, 0.80)',
                      'rgba(37, 99, 235, 0.52)',
                    ]}
                    start={{ x: 0, y: 0.5 }}
                    end={{ x: 1, y: 0.5 }}
                    style={StyleSheet.absoluteFill}
                  />

                  <View style={styles.promoContent}>
                    <View style={styles.promoBrandRow}>
                      <Ionicons name="ribbon" size={16} color="#FBBF24" />
                      <Text style={styles.promoHeadline}>Plan Like a Pro!</Text>
                    </View>
                    <Text style={styles.promoSubtext}>
                      Compare fastest routes, interchanges &{' '}
                      {polling.refetchInterval === false
                        ? t('freqPausedBackground')
                        : frequencyLabel(polling.tier)}
                      .
                    </Text>
                    <View style={styles.promoCtaPill}>
                      <Text style={styles.promoCtaText}>Try Smart Plan</Text>
                      <Ionicons name="arrow-forward" size={13} color="#0F1B33" />
                    </View>
                  </View>
                </View>
              </Pressable>

              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                  {t('homeNearbyTitle')}
                </Text>
                {(query.data?.length ?? 0) > 2 ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setShowAllNearby((prev) => !prev)}
                  >
                    <Text style={[typography.caption, { color: colors.accent, fontWeight: '700' }]}>
                      {showAllNearby ? 'Show Less' : `${t('homeViewAll')} →`}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          }
          ListEmptyComponent={
            coords === null ? (
              <GlassCard blurTarget={backdropRef} contentStyle={styles.emptyCardInner}>
                <StateView
                  transparent
                  kind="permission_denied"
                  title={t('nearbyNeedPointTitle')}
                  message={t('nearbyNeedPointBody')}
                  actionLabel={t('nearbyUseCurrentLocation')}
                  onAction={() => void loadCurrentLocation(true)}
                />
              </GlassCard>
            ) : query.isLoading ? (
              <GlassCard blurTarget={backdropRef} contentStyle={styles.emptyCardInner}>
                <StateView
                  transparent
                  kind="loading"
                  title="Finding nearby stations"
                  message="Checking station entrances and accessibility metadata."
                />
              </GlassCard>
            ) : query.isError ? (
              <GlassCard blurTarget={backdropRef} contentStyle={styles.emptyCardInner}>
                <StateView
                  transparent
                  kind={
                    query.error instanceof ApiClientError &&
                    (query.error.kind === 'offline' || query.error.kind === 'timeout')
                      ? 'offline'
                      : 'error'
                  }
                  title={
                    query.error instanceof ApiClientError &&
                    (query.error.kind === 'offline' || query.error.kind === 'timeout')
                      ? 'Nearby stations offline'
                      : 'Unable to load nearby stations'
                  }
                  message={
                    query.error instanceof ApiClientError &&
                    (query.error.kind === 'offline' || query.error.kind === 'timeout')
                      ? getDefaultApiBaseUrl().startsWith('https://')
                        ? `Having trouble reaching MetroAI cloud (${getDefaultApiBaseUrl()}). Check internet connection and tap Retry.`
                        : `Cannot reach MetroAI API at ${getDefaultApiBaseUrl()}. Check Wi-Fi or start the API server, then retry.`
                      : query.error.message
                  }
                  actionLabel="Retry"
                  onAction={() => void query.refetch()}
                />
              </GlassCard>
            ) : (
              <GlassCard blurTarget={backdropRef} contentStyle={styles.emptyCardInner}>
                <StateView
                  transparent
                  kind="empty"
                  title="No stations within 10 km"
                  message={`Your GPS is currently outside 10 km of ${cityLabel} metro stops. Tap Plan below to browse all stations.`}
                  actionLabel="Plan Metro Journey"
                  onAction={() => router.push('/(tabs)/plan')}
                />
              </GlassCard>
            )
          }
        />
      </SafeAreaView>

      <CityPickerModal visible={cityPickerVisible} onClose={() => setCityPickerVisible(false)} />

      <AqiDetailModal
        visible={aqiModalVisible}
        cityName={cityLabel}
        aqiData={aqiData}
        isRefreshing={aqiQuery.isFetching}
        onRefresh={() => void aqiQuery.refetch()}
        onClose={() => setAqiModalVisible(false)}
      />

      <ShortcutStationModal
        visible={shortcutKind !== null}
        kind={shortcutKind ?? 'home'}
        current={shortcutKind === 'office' ? officeStation : homeStation}
        onSave={(shortcut) =>
          shortcutKind === 'office' ? setOfficeStation(shortcut) : setHomeStation(shortcut)
        }
        onClear={() => (shortcutKind === 'office' ? setOfficeStation(null) : setHomeStation(null))}
        onClose={() => setShortcutKind(null)}
      />

      <StationScheduleModal
        visible={scheduleStation !== null}
        cityCode={cityCode}
        station={scheduleStation}
        onClose={() => setScheduleStation(null)}
        onBoardFromHere={(st) => {
          setPlanStations(st.stationId, officeStation?.stationId ?? '');
          router.push('/(tabs)/plan');
        }}
        onGoToHere={(st) => {
          const nearestId = query.data?.[0]?.station.stationId ?? '';
          setPlanStations(nearestId, st.stationId);
          router.push('/(tabs)/plan');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  heroBackdropBox: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandName: {
    fontSize: 18,
    fontWeight: Platform.OS === 'android' ? '700' : '800',
    letterSpacing: -0.3,
  },
  topRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  circlePillOuter: {
    borderRadius: radii.pill,
  },
  circlePillInner: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifDot: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#EF4444',
  },
  cityChipOuter: {
    borderRadius: radii.pill,
  },
  cityChipInner: {
    height: 38,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 120,
  },
  cityChipText: {
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  heroGreetingBlock: {
    marginTop: 2,
    marginBottom: 16,
    maxWidth: '78%',
    gap: 5,
  },
  homeServiceChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.pill,
    marginTop: 2,
  },
  homeServiceDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  homeServiceText: {
    fontSize: 11,
    fontWeight: '800',
    flexShrink: 1,
  },
  utilityStripRow: {
    flexDirection: 'row',
    gap: 8,
  },
  utilityFlex: {
    flex: 1,
    flexBasis: 0,
    minWidth: 0,
  },
  utilityCardOuter: {
    borderRadius: radii.pill,
  },
  utilityCardInner: {
    minHeight: 38,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  aqiPillOuter: {
    alignSelf: 'flex-start',
    borderRadius: radii.pill,
    marginTop: 4,
  },
  aqiPillInner: {
    minHeight: 34,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  aqiDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  aqiPillText: {
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  greetingTitle: {
    fontWeight: Platform.OS === 'android' ? '700' : '800',
    letterSpacing: -0.5,
  },
  passportPillRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'stretch',
  },
  shortcutFlex: {
    flex: 1,
    flexBasis: 0,
    minWidth: 0,
  },
  gamifiedPillInner: {
    minHeight: 58,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  gamifiedIcon: {
    width: 32,
    height: 32,
    borderRadius: radii.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gamifiedTextCol: {
    flex: 1,
    gap: 1,
  },
  gamifiedMeta: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  gamifiedValue: {
    fontSize: 12.5,
    fontWeight: Platform.OS === 'android' ? '700' : '800',
  },
  searchInner: {
    minHeight: 46,
    paddingLeft: 14,
    paddingRight: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  searchPlaceholder: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '500',
  },
  micBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: Platform.OS === 'android' ? '700' : '800',
  },
  quickGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  quickTileFlex: {
    flex: 1,
  },
  quickTileInner: {
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  quickIconBox: {
    width: 34,
    height: 34,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  promoCard: {
    borderRadius: radii.lg + 2,
    overflow: 'hidden',
    minHeight: 116,
    justifyContent: 'center',
    padding: 14,
    position: 'relative',
    shadowColor: '#0A2558',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 2,
  },
  promoContent: {
    gap: 5,
    maxWidth: '68%',
  },
  promoBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  promoHeadline: {
    color: '#FFFFFF',
    fontSize: 16.5,
    fontWeight: '800',
  },
  promoSubtext: {
    color: '#E2ECFF',
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
  },
  promoCtaPill: {
    marginTop: 4,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  promoCtaText: {
    color: '#0F1B33',
    fontSize: 11.5,
    fontWeight: '800',
  },
  stationCardInner: {
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stationIconBox: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stationBody: {
    flex: 1,
    gap: 2,
  },
  stationName: {
    fontSize: 15,
    fontWeight: '700',
  },
  stationMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  stationRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  nearestBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  nearestBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  scheduleChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  scheduleChipText: {
    fontSize: 11,
    fontWeight: '800',
  },
  emptyCardInner: {
    padding: 12,
  },
});
