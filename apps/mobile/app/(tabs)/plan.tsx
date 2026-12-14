import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import type { JourneyOptionDto, StationSummaryDto } from '@metroai/contracts';
import type { GeoPoint } from '@metroai/domain';
import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { useForm } from 'react-hook-form';
import { BackHandler, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { z } from 'zod';
import { CoachCrowdStrip } from '../../src/components/CoachCrowdStrip';
import { GlassCard } from '../../src/components/GlassCard';
import { MetroOperatingStatusBanner } from '../../src/components/MetroOperatingStatusBanner';
import { ProvenanceBadge } from '../../src/components/ProvenanceBadge';
import { StateView } from '../../src/components/StateView';
import { StationScheduleModal } from '../../src/components/StationScheduleModal';
import { useCityCatalog } from '../../src/features/cities/useCityCatalog';
import {
  evaluateMetroServiceStatus,
  formatStationSlugName,
  getLineBadgeStyle,
  getRouteTotalStops,
  resolveLegPlatformDisplay,
  sortJourneyOptions,
  type RouteFilterMode,
} from '../../src/features/journey/route-helpers';
import { usePlanJourney } from '../../src/features/journey/usePlanJourney';
import { useNearbyStations } from '../../src/features/nearby/useNearbyStations';
import { PrimaryPillButton } from '../../src/features/onboarding/OnboardingChrome';
import {
  matchCuratedLandmarkForCity,
  searchOsmPlaceNearestStations,
  type LandmarkResolution,
  type NearestStationForLandmark,
} from '../../src/features/stations/landmark-search';
import { useCityDirectory, useCityStations } from '../../src/features/stations/useCityStations';
import { useResponsiveLayout } from '../../src/hooks/useResponsiveLayout';
import { useTranslation } from '../../src/hooks/useTranslation';
import { expoPermissionAdapter } from '../../src/services/permissions-adapter';
import { useSessionStore } from '../../src/state/session-store';
import { useThemeColors } from '../../src/theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../../src/theme/tokens';

const PlanFormSchema = z.object({
  fromStationId: z.string().trim().min(1, 'Select boarding station'),
  toStationId: z.string().trim().min(1, 'Select destination station'),
});

type PlanFormValues = z.infer<typeof PlanFormSchema>;

const FILTER_MODES: readonly {
  readonly id: RouteFilterMode;
  readonly shortLabel: string;
}[] = [
  { id: 'best', shortLabel: 'Best' },
  { id: 'fastest', shortLabel: 'Fastest' },
  { id: 'fewer_changes', shortLabel: 'Direct' },
];

export default function PlanJourneyScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const { focus: initialFocusParam } = useLocalSearchParams<{ focus?: string }>();
  const { t } = useTranslation();
  const metrics = useResponsiveLayout();
  const backdropRef = useRef<ComponentRef<typeof View> | null>(null);
  const toInputRef = useRef<ComponentRef<typeof TextInput> | null>(null);
  const fullScreenFrame = {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    width: metrics.width,
    height: metrics.height,
  };

  const cityCode = useSessionStore((s) => s.selectedCityCode);
  const locale = useSessionStore((s) => s.locale);
  const setLocale = useSessionStore((s) => s.setLocale);
  const requireStepFree = useSessionStore((s) => s.requireStepFree);
  const setRequireStepFree = useSessionStore((s) => s.setRequireStepFree);
  const planFromStationId = useSessionStore((s) => s.planFromStationId);
  const planToStationId = useSessionStore((s) => s.planToStationId);
  const setPlanStations = useSessionStore((s) => s.setPlanStations);
  const recordRoutePlanned = useSessionStore((s) => s.recordRoutePlanned);
  const selectRouteOption = useSessionStore((s) => s.selectRouteOption);
  const lastKnownCoords = useSessionStore((s) => s.lastKnownCoords);
  const setLastKnownCoords = useSessionStore((s) => s.setLastKnownCoords);
  const planMutation = usePlanJourney(cityCode);

  const [filterMode, setFilterMode] = useState<RouteFilterMode>('best');
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [activeField, setActiveField] = useState<'from' | 'to' | null>(null);
  const [suggestionQuery, setSuggestionQuery] = useState('');
  const [fromLabel, setFromLabel] = useState(() => formatStationSlugName(planFromStationId));
  const [toLabel, setToLabel] = useState(() => formatStationSlugName(planToStationId));
  const [gpsCoords, setGpsCoords] = useState<GeoPoint | null>(() =>
    lastKnownCoords ? { lat: lastKnownCoords.lat, lng: lastKnownCoords.lng } : null,
  );
  const [osmLandmark, setOsmLandmark] = useState<LandmarkResolution | null>(null);
  const [searchingLandmark, setSearchingLandmark] = useState(false);
  const [selectedToLandmark, setSelectedToLandmark] = useState<{
    readonly placeName: string;
    readonly nearest: NearestStationForLandmark;
    readonly alternatives: readonly NearestStationForLandmark[];
  } | null>(null);
  const [scheduleStation, setScheduleStation] = useState<StationSummaryDto | null>(null);
  const manualClearedFromRef = useRef(false);

  const { cities } = useCityCatalog();
  const activeCityName = cities.find((c) => c.cityCode === cityCode)?.displayName ?? cityCode;
  const directoryQuery = useCityDirectory(cityCode, true);
  const hasVerifiedStepFreeStations = useMemo(
    () => (directoryQuery.data ?? []).some((st) => st.stepFreeAccess),
    [directoryQuery.data],
  );
  const effectiveRequireStepFree = requireStepFree && hasVerifiedStepFreeStations;

  const stationsQuery = useCityStations({
    cityCode,
    query: suggestionQuery,
    stepFreeOnly: effectiveRequireStepFree,
    enabled: true,
  });

  const curatedLandmark = useMemo(() => {
    if (!activeField) return null;
    return matchCuratedLandmarkForCity(
      suggestionQuery,
      cityCode,
      directoryQuery.data ?? [],
      effectiveRequireStepFree,
    );
  }, [activeField, suggestionQuery, cityCode, directoryQuery.data, effectiveRequireStepFree]);

  // Trigger bounded OSM Nominatim lookup only when query looks like a place and has no direct station/curated match
  useEffect(() => {
    const q = suggestionQuery.trim();
    if (
      !activeField ||
      q.length < 3 ||
      curatedLandmark !== null ||
      (stationsQuery.data?.length ?? 0) > 0 ||
      (directoryQuery.data?.length ?? 0) === 0
    ) {
      setOsmLandmark(null);
      setSearchingLandmark(false);
      return;
    }

    let cancelled = false;
    setSearchingLandmark(true);
    const timer = setTimeout(() => {
      void searchOsmPlaceNearestStations({
        query: q,
        cityCode,
        cityDisplayName: activeCityName,
        stations: directoryQuery.data ?? [],
        stepFreeOnly: effectiveRequireStepFree,
      }).then((res) => {
        if (!cancelled) {
          setOsmLandmark(res);
          setSearchingLandmark(false);
        }
      });
    }, 420);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    activeField,
    suggestionQuery,
    curatedLandmark,
    stationsQuery.data?.length,
    directoryQuery.data,
    cityCode,
    activeCityName,
    effectiveRequireStepFree,
  ]);

  const activeLandmark = curatedLandmark ?? osmLandmark;

  const nearbyQuery = useNearbyStations({
    cityCode,
    lat: gpsCoords?.lat ?? null,
    lng: gpsCoords?.lng ?? null,
    stepFreeOnly: effectiveRequireStepFree,
  });

  const {
    handleSubmit,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<PlanFormValues>({
    resolver: zodResolver(PlanFormSchema),
    defaultValues: {
      fromStationId: planFromStationId,
      toStationId: planToStationId,
    },
  });

  useEffect(() => {
    setValue('fromStationId', planFromStationId);
    setValue('toStationId', planToStationId);

    const resolveName = (id: string): string => {
      if (!id) return '';
      const hit = stationsQuery.data?.find((s) => s.stationId === id);
      return hit?.name ?? formatStationSlugName(id);
    };

    if (activeField !== 'from') {
      setFromLabel(resolveName(planFromStationId));
    }
    if (activeField !== 'to') {
      setToLabel(resolveName(planToStationId));
    }
  }, [planFromStationId, planToStationId, stationsQuery.data, activeField, setValue]);

  useEffect(() => {
    if (lastKnownCoords && Date.now() - lastKnownCoords.updatedAt < 45_000) {
      setGpsCoords({ lat: lastKnownCoords.lat, lng: lastKnownCoords.lng });
      return;
    }
    let active = true;
    const loadGpsSilent = async () => {
      const status = await expoPermissionAdapter.getForegroundLocationStatus();
      if (status !== 'foreground_only' && status !== 'precise_granted') return;
      const pos = await expoPermissionAdapter.getCurrentCoords();
      if (active && pos) {
        setGpsCoords(pos);
        setLastKnownCoords({ lat: pos.lat, lng: pos.lng, speedMps: null, updatedAt: Date.now() });
      }
    };
    void loadGpsSilent();
    return () => {
      active = false;
    };
  }, [lastKnownCoords, setLastKnownCoords]);

  useEffect(() => {
    const nearest = nearbyQuery.data?.[0]?.station;
    if (!nearest) return;
    if (
      !manualClearedFromRef.current &&
      !planFromStationId &&
      activeField !== 'from' &&
      !getValues('fromStationId')
    ) {
      setValue('fromStationId', nearest.stationId);
      setFromLabel(nearest.name);
      setPlanStations(nearest.stationId, getValues('toStationId'));
    }
  }, [nearbyQuery.data, planFromStationId, activeField, getValues, setPlanStations, setValue]);

  const handleSnapNearestFrom = async () => {
    manualClearedFromRef.current = false;
    let status = await expoPermissionAdapter.getForegroundLocationStatus();
    if (status !== 'foreground_only' && status !== 'precise_granted') {
      status = await expoPermissionAdapter.requestForegroundLocation();
    }
    if (status === 'foreground_only' || status === 'precise_granted') {
      const pos = await expoPermissionAdapter.getCurrentCoords();
      if (pos) setGpsCoords(pos);
    }
    const nearest = nearbyQuery.data?.[0]?.station;
    if (nearest) {
      setValue('fromStationId', nearest.stationId, { shouldValidate: true });
      setFromLabel(nearest.name);
      setPlanStations(nearest.stationId, getValues('toStationId'));
      setActiveField(null);
    }
  };

  const onSubmit = (values: PlanFormValues, confirmed = false) => {
    setActiveField(null);
    setPlanStations(values.fromStationId, values.toStationId);
    recordRoutePlanned();
    planMutation.mutate({
      fromStationId: values.fromStationId,
      toStationId: values.toStationId,
      requireStepFree: effectiveRequireStepFree,
      userConfirmedLocation: confirmed,
    });
  };

  const isOpeningDetailsRef = useRef(false);
  const resetPlanMutation = planMutation.reset;

  const resetPlannerFields = useCallback(() => {
    manualClearedFromRef.current = false;
    setValue('fromStationId', '');
    setValue('toStationId', '');
    setFromLabel('');
    setToLabel('');
    setPlanStations('', '');
    selectRouteOption(null);
    setSuggestionQuery('');
    setActiveField(null);
    setSelectedRouteId(null);
    setSelectedToLandmark(null);
    setOsmLandmark(null);
    setFilterMode('best');
    resetPlanMutation();
  }, [resetPlanMutation, selectRouteOption, setPlanStations, setValue]);

  const handleBackAndReset = useCallback(() => {
    isOpeningDetailsRef.current = false;
    resetPlannerFields();
    router.navigate('/(tabs)');
  }, [resetPlannerFields, router]);

  useFocusEffect(
    useCallback(() => {
      isOpeningDetailsRef.current = false;
      if (initialFocusParam === 'to') {
        const focusTimer = setTimeout(() => {
          setActiveField('to');
          toInputRef.current?.focus();
        }, 120);
        const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
          handleBackAndReset();
          return true;
        });
        return () => {
          clearTimeout(focusTimer);
          backSub.remove();
          if (!isOpeningDetailsRef.current) {
            resetPlannerFields();
          }
        };
      }
      const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
        handleBackAndReset();
        return true;
      });
      return () => {
        backSub.remove();
        if (!isOpeningDetailsRef.current) {
          resetPlannerFields();
        }
      };
    }, [handleBackAndReset, initialFocusParam, resetPlannerFields]),
  );

  const handleSwap = (planImmediately = false) => {
    const current = getValues();
    setValue('fromStationId', current.toStationId);
    setValue('toStationId', current.fromStationId);
    setFromLabel(toLabel);
    setToLabel(fromLabel);
    setPlanStations(current.toStationId, current.fromStationId);
    if (planImmediately && current.toStationId && current.fromStationId) {
      onSubmit({ fromStationId: current.toStationId, toStationId: current.fromStationId }, false);
    }
  };

  const handleSelectStation = (station: StationSummaryDto) => {
    const current = getValues();
    const targetField = activeField ?? (current.fromStationId.trim().length === 0 ? 'from' : 'to');

    if (targetField === 'from') {
      setValue('fromStationId', station.stationId, { shouldValidate: true });
      setFromLabel(station.name);
      setPlanStations(station.stationId, current.toStationId);
    } else {
      setSelectedToLandmark(null);
      setValue('toStationId', station.stationId, { shouldValidate: true });
      setToLabel(station.name);
      setPlanStations(current.fromStationId, station.stationId);
    }
    setSuggestionQuery('');
    setActiveField(null);
  };

  const handleSelectLandmarkStation = (
    landmark: LandmarkResolution,
    picked: NearestStationForLandmark,
  ) => {
    const current = getValues();
    const targetField = activeField ?? (current.fromStationId.trim().length === 0 ? 'from' : 'to');
    const st = picked.station;

    if (targetField === 'from') {
      setValue('fromStationId', st.stationId, { shouldValidate: true });
      setFromLabel(`${st.name} (near ${landmark.placeName})`);
      setPlanStations(st.stationId, current.toStationId);
      setSuggestionQuery('');
      setActiveField(null);
      if (current.toStationId && current.toStationId !== st.stationId) {
        onSubmit({ fromStationId: st.stationId, toStationId: current.toStationId }, false);
      }
      return;
    }

    setSelectedToLandmark({
      placeName: landmark.placeName,
      nearest: picked,
      alternatives: landmark.nearestStations.filter(
        (alt) => alt.station.stationId !== st.stationId,
      ),
    });
    setValue('toStationId', st.stationId, { shouldValidate: true });
    setToLabel(`${st.name} (near ${landmark.placeName})`);
    setPlanStations(current.fromStationId, st.stationId);
    setSuggestionQuery('');
    setActiveField(null);
    if (current.fromStationId && current.fromStationId !== st.stationId) {
      onSubmit({ fromStationId: current.fromStationId, toStationId: st.stationId }, false);
    }
  };

  const sortedOptions = useMemo(() => {
    const options = planMutation.data?.options ?? [];
    return sortJourneyOptions(options, filterMode);
  }, [planMutation.data?.options, filterMode]);

  const activeOption =
    sortedOptions.find((o) => o.routeId === selectedRouteId) ?? sortedOptions[0] ?? null;

  const [clockBucket, setClockBucket] = useState(() => Math.floor(Date.now() / 30_000));
  useEffect(() => {
    const timer = setInterval(() => {
      setClockBucket(Math.floor(Date.now() / 30_000));
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  const firstRouteMetroLeg = activeOption?.legs.find((leg) => leg.mode === 'metro');
  const serviceStatus = useMemo(
    () =>
      evaluateMetroServiceStatus({
        firstTrainTime: firstRouteMetroLeg?.operatingWindow?.firstTrainTime ?? '06:00',
        lastTrainTime: firstRouteMetroLeg?.operatingWindow?.lastTrainTime ?? '23:00',
        now: new Date(clockBucket * 30_000),
      }),
    [
      clockBucket,
      firstRouteMetroLeg?.operatingWindow?.firstTrainTime,
      firstRouteMetroLeg?.operatingWindow?.lastTrainTime,
    ],
  );

  const openDetails = (option: JourneyOptionDto) => {
    isOpeningDetailsRef.current = true;
    selectRouteOption(option);
    router.push('/route-details');
  };

  const renderRouteCard = ({ item, index }: { item: JourneyOptionDto; index: number }) => {
    const isSelected = activeOption?.routeId === item.routeId;
    const totalStops = getRouteTotalStops(item);
    const metroLegs = item.legs.filter((leg) => leg.mode === 'metro');
    const totalDistanceKm = metroLegs.reduce(
      (sum, leg) => sum + (typeof leg.distanceKm === 'number' ? leg.distanceKm : 0),
      0,
    );
    const legStatus = evaluateMetroServiceStatus({
      firstTrainTime: metroLegs[0]?.operatingWindow?.firstTrainTime ?? '06:00',
      lastTrainTime: metroLegs[0]?.operatingWindow?.lastTrainTime ?? '23:00',
    });
    const closesTime = metroLegs[0]?.operatingWindow?.lastTrainTime ?? null;
    const primaryCrowd = metroLegs[0]?.crowdSummary;
    const firstGuidance = metroLegs[0]?.coachGuidance;
    const crowdTone =
      primaryCrowd?.level === 'high' || primaryCrowd?.level === 'very_high'
        ? { bg: '#FEF3C7', fg: '#B45309', label: 'Est. Busy Crowd' }
        : primaryCrowd?.level === 'low'
          ? { bg: '#DCFCE7', fg: '#15803D', label: 'Est. Light Crowd' }
          : primaryCrowd?.level === 'moderate'
            ? { bg: '#E0F2FE', fg: '#0369A1', label: 'Est. Moderate Crowd' }
            : { bg: '#F1F5F9', fg: '#64748B', label: 'Crowd Unavailable' };
    const primaryStripe = metroLegs[0]
      ? getLineBadgeStyle(metroLegs[0].lineId, metroLegs[0].lineName, metroLegs[0].lineColorHex)
          .stripe
      : colors.accent;

    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: isSelected }}
        onPress={() => openDetails(item)}
      >
        <GlassCard
          isInteractive
          blurTarget={backdropRef}
          accentBottomColor={primaryStripe}
          style={isSelected ? { borderColor: colors.accent, borderWidth: 1.8 } : undefined}
          contentStyle={styles.routeCardInner}
        >
          <View style={styles.routeTopRow}>
            <View style={styles.routeBadgeGroup}>
              {index === 0 && filterMode === 'best' ? (
                <View style={[styles.badgePill, { backgroundColor: colors.verifiedBg }]}>
                  <Text style={[styles.badgeText, { color: colors.verifiedText }]}>
                    {t('planRecommended')}
                  </Text>
                </View>
              ) : null}
              <ProvenanceBadge provenance={item.provenance} />
              <View style={[styles.badgePill, { backgroundColor: crowdTone.bg }]}>
                <Ionicons name="people" size={11} color={crowdTone.fg} />
                <Text style={[styles.badgeText, { color: crowdTone.fg }]}>{crowdTone.label}</Text>
              </View>
              <View style={[styles.badgePill, { backgroundColor: colors.accentSoft }]}>
                <Ionicons name="accessibility" size={11} color={colors.accent} />
                <Text style={[styles.badgeText, { color: colors.accent }]}>
                  {item.stepFreeVerified ? 'Step-free' : 'Access'}
                </Text>
              </View>
            </View>
            <View style={[styles.routeArrowPill, { backgroundColor: colors.accentSoft }]}>
              <Ionicons name="chevron-forward" size={16} color={colors.accent} />
            </View>
          </View>

          <View style={styles.routeHeroRow}>
            <View style={styles.durationBlock}>
              <Text style={[styles.routeDuration, { color: colors.textPrimary }]}>
                {item.totalEstimatedMinutes} min
              </Text>
              {totalDistanceKm > 0 ? (
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  {Math.round(totalDistanceKm * 10) / 10} km est.
                </Text>
              ) : null}
            </View>

            <View style={styles.routeStatsRight}>
              <Text style={[styles.statsBold, { color: colors.textPrimary }]}>
                {item.interchangeCount} {item.interchangeCount === 1 ? 'Change' : 'Changes'} ·{' '}
                {totalStops} {totalStops === 1 ? 'Stop' : 'Stops'}
              </Text>
              <Text
                style={[
                  typography.caption,
                  {
                    color: legStatus.state === 'closed' ? colors.dangerText : colors.textSecondary,
                    fontWeight: legStatus.state === 'closed' ? '700' : '400',
                  },
                ]}
              >
                {legStatus.state === 'closed'
                  ? `Closed now · Next ${legStatus.firstTrain12h}`
                  : closesTime
                    ? `Closes ${legStatus.lastTrain12h}`
                    : 'Fare: Operator feed N/A'}
              </Text>
            </View>
          </View>

          <View style={styles.linesRow}>
            {metroLegs.map((leg, legIndex) => {
              const badge = getLineBadgeStyle(leg.lineId, leg.lineName, leg.lineColorHex);
              const legPf = resolveLegPlatformDisplay(leg, directoryQuery.data);
              const compactLineName = badge.label.replace(/\s+Line$/i, '');
              const compactPf = legPf.shortLabel.replace(' (Est.)', '');
              return (
                <View key={leg.legId} style={styles.legFlowItem}>
                  {legIndex > 0 ? (
                    <Ionicons name="arrow-forward" size={13} color={colors.textSecondary} />
                  ) : null}
                  <View style={[styles.linePill, { backgroundColor: badge.bg }]}>
                    <View style={[styles.lineDot, { backgroundColor: badge.stripe }]} />
                    <Text style={[styles.linePillText, { color: badge.text }]}>
                      {leg.stopCount} {compactLineName} · {compactPf}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>

          {firstGuidance ? <CoachCrowdStrip guidance={firstGuidance} compact /> : null}
        </GlassCard>
      </Pressable>
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <BlurTargetView ref={backdropRef} style={fullScreenFrame}>
        <LinearGradient
          colors={[colors.backgroundSoft, colors.background, colors.backgroundSoft]}
          style={fullScreenFrame}
        />
      </BlurTargetView>

      <SafeAreaView
        style={[
          styles.safeArea,
          { paddingHorizontal: metrics.horizontalPadding, gap: metrics.sectionGap },
        ]}
        edges={['top', 'left', 'right']}
      >
        <View style={styles.headerRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back and reset route"
            onPress={handleBackAndReset}
          >
            <GlassCard
              isInteractive
              blurTarget={backdropRef}
              style={styles.circleBtnOuter}
              contentStyle={styles.circleBtnInner}
            >
              <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
            </GlassCard>
          </Pressable>

          <View style={styles.headerTitleCol}>
            <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
              {t('planTitle')}
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              {cityCode.toUpperCase()} Metro Network
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => setRequireStepFree(!requireStepFree)}
          >
            <GlassCard
              isInteractive
              blurTarget={backdropRef}
              style={styles.circleBtnOuter}
              contentStyle={styles.circleBtnInner}
            >
              <Ionicons
                name="accessibility"
                size={18}
                color={requireStepFree ? colors.accent : colors.textSecondary}
              />
            </GlassCard>
          </Pressable>
        </View>

        <GlassCard
          blurTarget={backdropRef}
          accentBottomColor={colors.accent}
          contentStyle={styles.plannerCard}
        >
          <View style={styles.inputsRow}>
            <View style={styles.connectorGraphic}>
              <View style={[styles.dotOrigin, { borderColor: '#16A34A' }]} />
              <View style={[styles.connectorLine, { backgroundColor: colors.border }]} />
              <Ionicons name="location" size={16} color="#DC2626" />
            </View>

            <View style={styles.inputsStack}>
              <View style={styles.fieldRow}>
                <TextInput
                  accessibilityLabel={t('planFromPlaceholder')}
                  placeholder={t('planFromPlaceholder')}
                  placeholderTextColor={colors.textSecondary}
                  value={fromLabel}
                  onFocus={() => {
                    setActiveField('from');
                    setSuggestionQuery(fromLabel);
                  }}
                  onChangeText={(next) => {
                    setFromLabel(next);
                    setValue('fromStationId', '');
                    setPlanStations('', getValues('toStationId'));
                    setActiveField('from');
                    setSuggestionQuery(next);
                  }}
                  style={[styles.stationInput, { color: colors.textPrimary }]}
                />
                {fromLabel.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    hitSlop={8}
                    onPress={() => {
                      manualClearedFromRef.current = true;
                      setFromLabel('');
                      setValue('fromStationId', '');
                      setPlanStations('', getValues('toStationId'));
                      setSuggestionQuery('');
                      setSelectedRouteId(null);
                      resetPlanMutation();
                      setActiveField('from');
                    }}
                  >
                    <Ionicons name="close-circle" size={17} color={colors.textSecondary} />
                  </Pressable>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Use current nearest metro station"
                    hitSlop={8}
                    onPress={() => void handleSnapNearestFrom()}
                  >
                    <Ionicons name="locate" size={17} color={colors.accent} />
                  </Pressable>
                )}
              </View>

              <View style={[styles.hairline, { backgroundColor: colors.border }]} />

              <View style={styles.fieldRow}>
                <TextInput
                  ref={toInputRef}
                  accessibilityLabel={t('planToPlaceholder')}
                  placeholder={t('planToPlaceholder')}
                  placeholderTextColor={colors.textSecondary}
                  value={toLabel}
                  onFocus={() => {
                    setActiveField('to');
                    setSuggestionQuery(toLabel);
                  }}
                  onChangeText={(next) => {
                    setToLabel(next);
                    setValue('toStationId', '');
                    setPlanStations(getValues('fromStationId'), '');
                    setActiveField('to');
                    setSuggestionQuery(next);
                  }}
                  style={[styles.stationInput, { color: colors.textPrimary }]}
                />
                {toLabel.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    hitSlop={8}
                    onPress={() => {
                      setToLabel('');
                      setValue('toStationId', '');
                      setPlanStations(getValues('fromStationId'), '');
                      setSuggestionQuery('');
                      setSelectedRouteId(null);
                      planMutation.reset();
                      setActiveField('to');
                    }}
                  >
                    <Ionicons name="close-circle" size={17} color={colors.textSecondary} />
                  </Pressable>
                ) : null}
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Swap stations"
              onPress={() => handleSwap(false)}
              style={[styles.swapPill, { borderColor: colors.border }]}
            >
              <Ionicons name="swap-vertical" size={18} color={colors.textPrimary} />
            </Pressable>
          </View>

          <View style={[styles.toolbarHairline, { backgroundColor: colors.border }]} />

          <View style={styles.quickActionRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => handleSwap(true)}
              style={[styles.toolChip, { borderColor: colors.border }]}
            >
              <Ionicons name="repeat" size={12} color={colors.textPrimary} />
              <Text numberOfLines={1} style={[styles.toolChipText, { color: colors.textPrimary }]}>
                Return
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setRequireStepFree(!requireStepFree)}
              style={[
                styles.toolChip,
                {
                  borderColor: requireStepFree ? colors.accent : colors.border,
                  backgroundColor: requireStepFree ? colors.verifiedBg : colors.chipSurface,
                },
              ]}
            >
              <Ionicons
                name="accessibility"
                size={12}
                color={requireStepFree ? colors.verifiedText : colors.textSecondary}
              />
              <Text
                numberOfLines={1}
                style={[
                  styles.toolChipText,
                  { color: requireStepFree ? colors.verifiedText : colors.textPrimary },
                ]}
              >
                {requireStepFree ? 'Access On' : 'Access'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={resetPlannerFields}
              style={[
                styles.toolChip,
                { borderColor: colors.border, backgroundColor: 'rgba(254,226,226,0.55)' },
              ]}
            >
              <Ionicons name="refresh" size={12} color={colors.dangerText} />
              <Text numberOfLines={1} style={[styles.toolChipText, { color: colors.dangerText }]}>
                Reset
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setLocale(locale === 'hi' ? 'en' : 'hi')}
              style={[
                styles.toolChip,
                { borderColor: colors.border, backgroundColor: colors.accentSoft },
              ]}
            >
              <Ionicons name="language" size={12} color={colors.accent} />
              <Text numberOfLines={1} style={[styles.toolChipText, { color: colors.accent }]}>
                {locale === 'hi' ? 'EN' : 'हिन्दी'}
              </Text>
            </Pressable>
          </View>
        </GlassCard>

        {activeField ? (
          <GlassCard blurTarget={backdropRef} contentStyle={styles.suggestionsInner}>
            {activeLandmark ? (
              <View style={styles.landmarkSuggestSection}>
                <Text style={[styles.landmarkBannerTitle, { color: colors.accent }]}>
                  📍 &quot;{activeLandmark.placeName}&quot; is not a metro station — Nearest stops:
                </Text>
                {activeLandmark.nearestStations.map((ns) => (
                  <Pressable
                    key={`lm-${ns.station.stationId}`}
                    accessibilityRole="button"
                    onPress={() => handleSelectLandmarkStation(activeLandmark, ns)}
                    style={[styles.landmarkPickRow, { borderColor: colors.border }]}
                  >
                    <Ionicons name="subway" size={16} color={colors.accent} />
                    <View style={styles.suggestionBody}>
                      <Text
                        numberOfLines={1}
                        style={[styles.suggestionName, { color: colors.textPrimary }]}
                      >
                        {ns.station.name}
                      </Text>
                      <Text style={[typography.caption, { color: colors.textSecondary }]}>
                        {ns.distanceLabel} from {activeLandmark.placeName} · ~{ns.autoMinutes}m auto
                        / ~{ns.walkMinutes}m walk
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      hitSlop={6}
                      onPress={(e) => {
                        e.stopPropagation();
                        setScheduleStation(ns.station);
                      }}
                      style={[styles.scheduleIconBtn, { backgroundColor: colors.accentSoft }]}
                    >
                      <Ionicons name="time-outline" size={14} color={colors.accent} />
                    </Pressable>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {stationsQuery.isPending ? (
              <Text
                style={[typography.caption, { color: colors.textSecondary, paddingVertical: 8 }]}
              >
                Searching stations in {cityCode}...
              </Text>
            ) : stationsQuery.isError ? (
              <Text style={[typography.caption, { color: colors.dangerText, paddingVertical: 8 }]}>
                Unable to load stations ({stationsQuery.error.message}).
              </Text>
            ) : stationsQuery.data && stationsQuery.data.length > 0 ? (
              stationsQuery.data.slice(0, 6).map((st) => {
                const badges =
                  st.lineBadges && st.lineBadges.length > 0
                    ? st.lineBadges.map((b) => getLineBadgeStyle(b.lineId, b.name, b.colorHex))
                    : st.lineIds.map((id) => getLineBadgeStyle(id));
                const primaryColor = badges[0]?.stripe ?? colors.accent;

                return (
                  <Pressable
                    key={st.stationId}
                    accessibilityRole="button"
                    onPress={() => handleSelectStation(st)}
                    style={[styles.suggestionRow, { borderBottomColor: colors.border }]}
                  >
                    <View style={[styles.suggestionStripe, { backgroundColor: primaryColor }]} />
                    <View style={styles.suggestionBody}>
                      <Text
                        numberOfLines={1}
                        style={[styles.suggestionName, { color: colors.textPrimary }]}
                      >
                        {st.name}
                      </Text>
                      <View style={styles.stationLinesRow}>
                        {badges.slice(0, 3).map((b, idx) => (
                          <View key={`${st.stationId}:${idx}`} style={styles.stationLineTag}>
                            <View style={[styles.lineDotSmall, { backgroundColor: b.stripe }]} />
                            <Text style={[typography.caption, { color: colors.textSecondary }]}>
                              {b.label}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Upcoming trains at ${st.name}`}
                      hitSlop={6}
                      onPress={(e) => {
                        e.stopPropagation();
                        setScheduleStation(st);
                      }}
                      style={[styles.scheduleIconBtn, { backgroundColor: colors.accentSoft }]}
                    >
                      <Ionicons name="time-outline" size={14} color={colors.accent} />
                    </Pressable>
                  </Pressable>
                );
              })
            ) : searchingLandmark ? (
              <Text
                style={[typography.caption, { color: colors.textSecondary, paddingVertical: 8 }]}
              >
                Looking up nearest metro station for &quot;{suggestionQuery.trim()}&quot;...
              </Text>
            ) : !activeLandmark ? (
              <Text
                style={[typography.caption, { color: colors.textSecondary, paddingVertical: 8 }]}
              >
                No matching station or landmark in {cityCode}. Try another place name.
              </Text>
            ) : null}
          </GlassCard>
        ) : null}

        {errors.fromStationId || errors.toStationId ? (
          <Text style={[typography.caption, { color: colors.dangerText }]}>
            {errors.fromStationId?.message ?? errors.toStationId?.message}
          </Text>
        ) : null}

        <View style={styles.searchControlsRow}>
          <View style={[styles.segmentedTrack, { borderColor: colors.border }]}>
            {FILTER_MODES.map((mode) => {
              const active = filterMode === mode.id;
              return (
                <Pressable
                  key={mode.id}
                  accessibilityRole="button"
                  onPress={() => setFilterMode(mode.id)}
                  style={[
                    styles.segmentedTab,
                    active ? { backgroundColor: colors.surface } : undefined,
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentedText,
                      { color: active ? colors.accent : colors.textSecondary },
                    ]}
                  >
                    {mode.shortLabel}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => void handleSubmit((v) => onSubmit(v, false))()}
            style={[styles.findBtn, { backgroundColor: colors.accent }]}
          >
            <Ionicons name="search" size={16} color="#FFFFFF" />
            <Text style={styles.findBtnText}>Find Route</Text>
          </Pressable>
        </View>

        <MetroOperatingStatusBanner
          status={serviceStatus}
          blurTarget={backdropRef}
          compact={sortedOptions.length > 0}
        />

        <FlatList
          data={sortedOptions}
          keyExtractor={(item) => item.routeId}
          renderItem={renderRouteCard}
          contentContainerStyle={[
            styles.resultsList,
            { paddingBottom: activeOption ? 16 : metrics.tabBarClearance },
          ]}
          showsVerticalScrollIndicator={false}
          {...(activeOption && sortedOptions.length > 0
            ? {
                ListFooterComponent: (
                  <GlassCard blurTarget={backdropRef} contentStyle={styles.summaryFooterCard}>
                    <View style={styles.summaryFooterHeader}>
                      <Ionicons name="document-text-outline" size={16} color={colors.accent} />
                      <Text style={[styles.summaryFooterTitle, { color: colors.textPrimary }]}>
                        {selectedToLandmark
                          ? `Trip Summary · To ${selectedToLandmark.placeName}`
                          : 'Journey Summary'}
                      </Text>
                    </View>

                    <Text
                      style={[typography.caption, { color: colors.textPrimary, lineHeight: 18 }]}
                    >
                      Metro: {fromLabel || 'Origin'} →{' '}
                      {selectedToLandmark ? selectedToLandmark.nearest.station.name : toLabel} ·{' '}
                      <Text style={{ fontWeight: '800' }}>
                        ~{activeOption.totalEstimatedMinutes} min
                      </Text>
                      {' · '}
                      {getRouteTotalStops(activeOption)} stops · {activeOption.interchangeCount}{' '}
                      {activeOption.interchangeCount === 1 ? 'change' : 'changes'}.
                    </Text>

                    {selectedToLandmark ? (
                      <View style={[styles.landmarkSummaryNote, { borderColor: colors.border }]}>
                        <Text
                          style={[
                            typography.caption,
                            { color: colors.textPrimary, lineHeight: 18 },
                          ]}
                        >
                          📍{' '}
                          <Text style={{ fontWeight: '800' }}>{selectedToLandmark.placeName}</Text>{' '}
                          is a landmark (no direct metro inside). Alight at{' '}
                          <Text style={{ fontWeight: '800' }}>
                            {selectedToLandmark.nearest.station.name}
                          </Text>{' '}
                          ({selectedToLandmark.nearest.distanceLabel} away · ~
                          {selectedToLandmark.nearest.autoMinutes}m auto / ~
                          {selectedToLandmark.nearest.walkMinutes}m walk). Total door-to-landmark:{' '}
                          <Text style={{ fontWeight: '800', color: colors.accent }}>
                            ~
                            {activeOption.totalEstimatedMinutes +
                              selectedToLandmark.nearest.autoMinutes}
                            –
                            {activeOption.totalEstimatedMinutes +
                              selectedToLandmark.nearest.walkMinutes}{' '}
                            min
                          </Text>
                          .
                        </Text>

                        {selectedToLandmark.alternatives.length > 0 ? (
                          <View style={styles.altStationsRow}>
                            <Text style={[typography.caption, { color: colors.textSecondary }]}>
                              Also nearby:
                            </Text>
                            {selectedToLandmark.alternatives.map((alt) => (
                              <Pressable
                                key={`alt-${alt.station.stationId}`}
                                accessibilityRole="button"
                                onPress={() => {
                                  setSelectedToLandmark({
                                    placeName: selectedToLandmark.placeName,
                                    nearest: alt,
                                    alternatives: [
                                      selectedToLandmark.nearest,
                                      ...selectedToLandmark.alternatives.filter(
                                        (a) => a.station.stationId !== alt.station.stationId,
                                      ),
                                    ],
                                  });
                                  setValue('toStationId', alt.station.stationId);
                                  setToLabel(
                                    `${alt.station.name} (near ${selectedToLandmark.placeName})`,
                                  );
                                  const fromId = getValues('fromStationId');
                                  if (fromId) {
                                    onSubmit(
                                      { fromStationId: fromId, toStationId: alt.station.stationId },
                                      false,
                                    );
                                  }
                                }}
                                style={[styles.altChip, { borderColor: colors.border }]}
                              >
                                <Text
                                  style={[
                                    typography.caption,
                                    { color: colors.accent, fontWeight: '700' },
                                  ]}
                                >
                                  {alt.station.name} ({alt.distanceLabel})
                                </Text>
                              </Pressable>
                            ))}
                          </View>
                        ) : null}
                      </View>
                    ) : null}

                    {activeOption.legs.find((l) => l.mode === 'metro')?.coachGuidance ? (
                      <Text style={[typography.caption, { color: colors.textSecondary }]}>
                        👥{' '}
                        {
                          activeOption.legs.find((l) => l.mode === 'metro')?.coachGuidance
                            ?.advisoryNote
                        }
                      </Text>
                    ) : null}
                  </GlassCard>
                ),
              }
            : {})}
          ListEmptyComponent={
            planMutation.isPending ? (
              <GlassCard blurTarget={backdropRef} contentStyle={styles.stateBox}>
                <StateView
                  kind="loading"
                  title="Finding optimal metro routes"
                  message="Checking station transfers and accessible pathways."
                />
              </GlassCard>
            ) : planMutation.isError ? (
              <GlassCard blurTarget={backdropRef} contentStyle={styles.stateBox}>
                <StateView
                  kind="error"
                  title="Journey planning failed"
                  message={planMutation.error.message}
                />
              </GlassCard>
            ) : (
              <GlassCard blurTarget={backdropRef} contentStyle={styles.stateBox}>
                {stationsQuery.isPending ? (
                  <StateView
                    kind="loading"
                    title="Loading metro stations"
                    message={`Fetching verified stations for ${cityCode}.`}
                  />
                ) : stationsQuery.isError ? (
                  <StateView
                    kind="error"
                    title="Station list unavailable"
                    message={stationsQuery.error.message}
                  />
                ) : stationsQuery.data && stationsQuery.data.length > 0 ? (
                  <View style={styles.quickStationsWrap}>
                    <Text style={[typography.heading, { color: colors.textPrimary }]}>
                      Popular Stations
                    </Text>
                    <Text style={[typography.caption, { color: colors.textSecondary }]}>
                      Tap any station to fill From or To, or search by name above.
                    </Text>
                    <View style={styles.quickStationsRow}>
                      {stationsQuery.data.slice(0, 10).map((st) => {
                        const firstBadge = st.lineBadges?.[0]
                          ? getLineBadgeStyle(
                              st.lineBadges[0].lineId,
                              st.lineBadges[0].name,
                              st.lineBadges[0].colorHex,
                            )
                          : getLineBadgeStyle(st.lineIds[0] ?? null);
                        return (
                          <Pressable
                            key={st.stationId}
                            accessibilityRole="button"
                            onPress={() => handleSelectStation(st)}
                            style={[
                              styles.quickStationChip,
                              {
                                backgroundColor: colors.chipSurface,
                                borderColor: colors.border,
                              },
                            ]}
                          >
                            <View
                              style={[styles.lineDotSmall, { backgroundColor: firstBadge.stripe }]}
                            />
                            <Text
                              numberOfLines={1}
                              style={[styles.quickStationText, { color: colors.textPrimary }]}
                            >
                              {st.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ) : (
                  <StateView
                    kind="empty"
                    title="No stations loaded yet"
                    message={`No verified station dataset is currently loaded for ${cityCode}.`}
                  />
                )}
              </GlassCard>
            )
          }
        />

        {activeOption ? (
          <View style={[styles.footer, { paddingBottom: metrics.tabBarClearance - 6 }]}>
            <PrimaryPillButton
              label={t('planViewDetails')}
              showArrow
              arrowPlacement="inline"
              blurTarget={backdropRef}
              onPress={() => openDetails(activeOption)}
            />
          </View>
        ) : null}
      </SafeAreaView>

      <StationScheduleModal
        visible={scheduleStation !== null}
        cityCode={cityCode}
        station={scheduleStation}
        onClose={() => setScheduleStation(null)}
        onBoardFromHere={(st) => {
          setValue('fromStationId', st.stationId, { shouldValidate: true });
          setFromLabel(st.name);
          setPlanStations(st.stationId, getValues('toStationId'));
        }}
        onGoToHere={(st) => {
          setValue('toStationId', st.stationId, { shouldValidate: true });
          setToLabel(st.name);
          setPlanStations(getValues('fromStationId'), st.stationId);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safeArea: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  circleBtnOuter: {
    borderRadius: radii.pill,
  },
  circleBtnInner: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleCol: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '800',
  },
  plannerCard: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  inputsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  connectorGraphic: {
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 70,
    paddingVertical: 4,
  },
  dotOrigin: {
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 3.5,
  },
  connectorLine: {
    width: 2,
    flex: 1,
    marginVertical: 3,
  },
  inputsStack: {
    flex: 1,
    gap: 2,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
    gap: 6,
  },
  stationInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    paddingVertical: 6,
  },
  hairline: {
    height: 1,
  },
  swapPill: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolbarHairline: {
    height: 1,
  },
  quickActionRow: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    gap: 5,
  },
  toolChip: {
    flex: 1,
    flexBasis: 0,
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 4,
    borderRadius: radii.pill,
    borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.72)',
  },
  toolChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  suggestionsInner: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  suggestionStripe: {
    width: 3.5,
    height: 28,
    borderRadius: 2,
  },
  suggestionBody: {
    flex: 1,
    gap: 2,
  },
  suggestionName: {
    fontSize: 14,
    fontWeight: '700',
  },
  stationLinesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  stationLineTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  lineDotSmall: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  searchControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  segmentedTrack: {
    flex: 1.4,
    flexDirection: 'row',
    borderRadius: radii.pill,
    borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.55)',
    padding: 3,
    gap: 2,
  },
  segmentedTab: {
    flex: 1,
    minHeight: 36,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentedText: {
    fontSize: 12,
    fontWeight: '700',
  },
  findBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  findBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  resultsList: {
    gap: spacing.sm + 2,
    paddingBottom: spacing.md,
  },
  routeCardInner: {
    padding: spacing.sm + 4,
    gap: 6,
  },
  routeTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  routeBadgeGroup: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  routeArrowPill: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  routeHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  durationBlock: {
    gap: 1,
  },
  routeDuration: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  routeStatsRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  statsBold: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  linesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  legFlowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  linePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  lineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  linePillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  stateBox: {
    padding: spacing.md,
  },
  quickStationsWrap: {
    gap: spacing.sm,
  },
  quickStationsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  quickStationChip: {
    minHeight: 38,
    maxWidth: '100%',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  quickStationText: {
    fontSize: 13,
    fontWeight: '600',
  },
  footer: {
    paddingBottom: spacing.md,
    paddingTop: spacing.xs,
  },
  landmarkSuggestSection: {
    gap: 6,
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(148,163,184,0.35)',
  },
  landmarkBannerTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  landmarkPickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: 'rgba(239,246,255,0.8)',
  },
  scheduleIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryFooterCard: {
    marginTop: 6,
    padding: spacing.md,
    gap: 8,
  },
  summaryFooterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  summaryFooterTitle: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  landmarkSummaryNote: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: 10,
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.6)',
  },
  altStationsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  altChip: {
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
    backgroundColor: '#FFFFFF',
  },
});
