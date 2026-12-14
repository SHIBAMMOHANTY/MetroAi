import { ListCitiesResponseSchema, type JourneyOptionDto } from '@metroai/contracts';
import { classifyUsAqi } from '@metroai/domain';
import { describe, expect, it, vi } from 'vitest';
import { getAqiBadgeColors } from '../src/features/air-quality/useCityAirQuality';
import {
  computeLiveWalkTracking,
  splitPolylineByProgress,
} from '../src/features/indoor/shortest-path-map';
import {
  computeCommuterProgress,
  computeRouteStopStatuses,
  computeSlippyMapLayout,
  evaluateMetroServiceStatus,
  formatDistanceCompact,
  formatSpeedKmh,
  formatStationSlugName,
  getGreetingKeyForHour,
  getLineBadgeStyle,
  getRouteTotalStops,
  matchLiveJourneyProgress,
  projectGeoPointsToViewport,
  resolveLegPlatformDisplay,
  shiftGeoCenterByPixels,
  sortJourneyOptions,
} from '../src/features/journey/route-helpers';
import {
  checkBiometricSupport,
  formatBiometricErrorMessage,
  loginWithBiometrics,
  loginWithCredentials,
  registerCommuterProfile,
  setProfileBiometricsEnabled,
  signOutAuthSession,
  type BiometricAuthAdapter,
  type SecureStorageAdapter,
} from '../src/services/auth-service';
import { buildInterchangeVoicePrompt } from '../src/services/voice-guidance';
import {
  filterCitiesByQuery,
  mergeApiCitiesWithFallback,
  ONBOARDING_CITY_CATALOG,
} from '../src/features/onboarding/city-catalog';
import {
  buildIndoorShortestPathPlan,
  getStepTextByLocale,
} from '../src/features/indoor/shortest-path-map';
import {
  buildLiveJourneyNotificationContent,
  buildWeatherNotificationContent,
  pickRandomCommuterJoke,
} from '../src/services/notifications-service';
import {
  runOtaCheckAndUpdateFlow,
  type OtaUpdatePhase,
  type UpdatesAdapter,
} from '../src/services/ota-updates';
import { getFrequencyLabel, translate } from '../src/i18n/translations';
import { matchCuratedLandmarkForCity } from '../src/features/stations/landmark-search';
import { filterStationsLocally } from '../src/features/stations/useCityStations';
import { bucketCoords, NEARBY_COORD_BUCKET_STEP } from '../src/utils/geo';
import {
  type ApiClientError,
  createApiClient,
  DEFAULT_PRODUCTION_API_URL,
  getDefaultApiBaseUrl,
  resolveApiBaseUrlFromHostUri,
} from '../src/services/api-client';
import { fallbackArAdapter } from '../src/services/ar-adapter';
import {
  applyOnboardingPermissions,
  detectCurrentMetroCity,
} from '../src/services/permissions-adapter';
import { useSessionStore } from '../src/state/session-store';

vi.mock('expo-location', () => ({}));
vi.mock('expo-constants', () => ({
  default: { expoConfig: null, manifest2: null },
}));

describe('mobile services and state', () => {
  it('provides a 2D fallback when native AR is unavailable', async () => {
    const status = await fallbackArAdapter.checkAvailability();
    expect(status.supported).toBe(false);
    expect(status.fallbackMode).toBe('2d_step_list');
  });

  it('normalizes structured API error envelopes and validates responses', async () => {
    const errorClient = createApiClient({
      baseUrl: 'http://localhost:3001',
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            error: {
              code: 'NOT_FOUND',
              message: 'Unsupported city',
              requestId: 'req-1',
            },
          }),
          { status: 404 },
        ),
    });

    await expect(errorClient.request('/v1/cities', ListCitiesResponseSchema)).rejects.toMatchObject(
      {
        kind: 'http_error',
        statusCode: 404,
        code: 'NOT_FOUND',
      } satisfies Partial<ApiClientError>,
    );
  });

  it('rejects malformed server payloads rather than trusting unvalidated JSON', async () => {
    const badClient = createApiClient({
      baseUrl: 'http://localhost:3001',
      fetchImpl: async () => new Response(JSON.stringify({ unexpected: true }), { status: 200 }),
    });

    await expect(badClient.request('/v1/cities', ListCitiesResponseSchema)).rejects.toMatchObject({
      kind: 'invalid_response',
    } satisfies Partial<ApiClientError>);
  });

  it('manages transient session UI state and onboarding consent cleanly', () => {
    useSessionStore.getState().setRequireStepFree(true);
    expect(useSessionStore.getState().requireStepFree).toBe(true);
    useSessionStore.getState().setRequireStepFree(false);

    useSessionStore.getState().completeOnboarding({
      locationPermissionState: 'foreground_only',
      notificationsOptIn: true,
      cameraOptIn: false,
    });
    expect(useSessionStore.getState().hasCompletedOnboarding).toBe(true);
    expect(useSessionStore.getState().locationPermissionState).toBe('foreground_only');
    useSessionStore.getState().resetOnboarding();
    expect(useSessionStore.getState().hasCompletedOnboarding).toBe(false);
  });

  it('does not request OS location unless passenger opts in during onboarding', async () => {
    const requestForegroundLocation = vi.fn(async () => 'foreground_only' as const);

    const skippedLocation = await applyOnboardingPermissions(
      {
        requestLocation: false,
        notificationsOptIn: true,
        cameraOptIn: false,
      },
      {
        requestForegroundLocation,
        getForegroundLocationStatus: vi.fn(async () => 'undetermined' as const),
        getCurrentCoords: vi.fn(async () => null),
      },
    );

    expect(requestForegroundLocation).not.toHaveBeenCalled();
    expect(skippedLocation.locationPermissionState).toBe('undetermined');

    const optedIn = await applyOnboardingPermissions(
      {
        requestLocation: true,
        notificationsOptIn: false,
        cameraOptIn: true,
      },
      {
        requestForegroundLocation,
        getForegroundLocationStatus: vi.fn(async () => 'undetermined' as const),
        getCurrentCoords: vi.fn(async () => null),
      },
    );

    expect(requestForegroundLocation).toHaveBeenCalledTimes(1);
    expect(optedIn.locationPermissionState).toBe('foreground_only');
    expect(optedIn.cameraOptIn).toBe(true);
  });

  it('supports multilingual local languages with English as default and fallback', () => {
    expect(useSessionStore.getState().locale).toBe('en');

    expect(translate('en', 'tabSafety')).toBe('Safety');
    expect(translate('hi', 'tabSafety')).toBe('सुरक्षा');
    expect(translate('or', 'tabSafety')).toBe('ସୁରକ୍ଷା');
    expect(translate('ta', 'tabSafety')).toBe('பாதுகாப்பு');
    // Sparse locales fall back gracefully to English for keys not yet overridden.
    expect(translate('bn', 'onboardingPrivacyFooter')).toBe('Your data is private and secure.');

    expect(getFrequencyLabel('en', 'balanced')).toContain('30s');
    expect(getFrequencyLabel('or', 'battery_saver')).toContain('60s');

    useSessionStore.getState().setLocale('hi');
    useSessionStore.getState().setUpdateFrequencyTier('live_active');
    expect(useSessionStore.getState().locale).toBe('hi');
    expect(useSessionStore.getState().updateFrequencyTier).toBe('live_active');
    useSessionStore.getState().setLocale('en');
    useSessionStore.getState().setUpdateFrequencyTier('balanced');
  });

  it('lists only operational metros, excludes Bhubaneswar while unlaunched, and merges newly launched API cities', async () => {
    expect(ONBOARDING_CITY_CATALOG).toHaveLength(20);
    expect(ONBOARDING_CITY_CATALOG.some((c) => c.cityCode === 'bhubaneswar')).toBe(false);
    expect(ONBOARDING_CITY_CATALOG.some((c) => c.cityCode === 'reference-metro')).toBe(false);

    const mumbai = filterCitiesByQuery(ONBOARDING_CITY_CATALOG, 'mumbai');
    expect(mumbai.map((c) => c.cityCode)).toEqual(['mumbai', 'navi-mumbai']);

    // Standing in Bhubaneswar returns outside_coverage while BBSR metro is not operational.
    const bbsrDetect = await detectCurrentMetroCity(
      { requestIfNeeded: false },
      {
        getForegroundLocationStatus: async () => 'foreground_only',
        requestForegroundLocation: async () => 'foreground_only',
        getCurrentCoords: async () => ({ lat: 20.2961, lng: 85.8245 }),
      },
    );
    expect(bbsrDetect.status).toBe('outside_coverage');

    const detected = await detectCurrentMetroCity(
      { requestIfNeeded: false },
      {
        getForegroundLocationStatus: async () => 'foreground_only',
        requestForegroundLocation: async () => 'foreground_only',
        getCurrentCoords: async () => ({ lat: 12.97, lng: 77.59 }),
      },
    );
    expect(detected.status).toBe('detected');
    if (detected.status === 'detected') {
      expect(detected.cityCode).toBe('bengaluru');
    }

    // Dynamic backend cities are added automatically without requiring mobile updates.
    const merged = mergeApiCitiesWithFallback([
      {
        cityCode: 'surat',
        displayName: 'Surat',
        timezone: 'Asia/Kolkata',
        locales: ['en', 'gu'],
        operatorId: 'gmrc-surat',
        datasetVersion: '2026.12.14',
        operationalStatus: 'operational',
        center: { lat: 21.1702, lng: 72.8311 },
        stationCount: 12,
        capabilities: {
          liveFeed: false,
          indoorRouting: false,
          ticketing: false,
          crowdIntelligence: false,
        },
      },
      {
        cityCode: 'bhubaneswar',
        displayName: 'Bhubaneswar',
        timezone: 'Asia/Kolkata',
        locales: ['en', 'or'],
        operatorId: 'odisha-metro',
        datasetVersion: 'under-construction',
        operationalStatus: 'under_construction',
        center: { lat: 20.2961, lng: 85.8245 },
        stationCount: 0,
        capabilities: {
          liveFeed: false,
          indoorRouting: false,
          ticketing: false,
          crowdIntelligence: false,
        },
      },
    ]);
    expect(merged.map((c) => c.cityCode)).toEqual(['surat']);
    expect(merged[0]?.localLanguage).toBe('gu');

    useSessionStore.getState().setSelectedCityCode('mumbai');
    expect(useSessionStore.getState().selectedCityCode).toBe('mumbai');
    useSessionStore.getState().setSelectedCityCode('delhi-ncr', false);
  });

  it('sorts routes, formats distances, and manages home/office & active journey state', () => {
    const provenance = {
      confidence: 'verified' as const,
      source: 'static_schedule' as const,
      sourceId: 'test-fixture',
      observedAt: '2026-12-14T00:00:00.000Z',
    };
    const fastButTwoChanges: JourneyOptionDto = {
      routeId: 'r-fast',
      totalEstimatedMinutes: 25,
      interchangeCount: 2,
      stepFreeVerified: true,
      fallbackMode: 'none',
      requiresPassengerConfirmation: false,
      degradedReasons: [],
      provenance,
      legs: [
        {
          legId: 'l1',
          mode: 'metro',
          lineId: 'pink',
          fromStationId: 's1',
          fromStationName: 'Station A',
          toStationId: 's2',
          toStationName: 'Station B',
          stopCount: 5,
          estimatedMinutes: 15,
          platformAssignment: { value: null, provenance },
          crowdSummary: { level: 'unavailable', isOfficialOperatorFeed: false, provenance },
        },
      ],
    };
    const fewerChangesOption: JourneyOptionDto = {
      ...fastButTwoChanges,
      routeId: 'r-direct',
      totalEstimatedMinutes: 30,
      interchangeCount: 0,
    };

    expect(sortJourneyOptions([fewerChangesOption, fastButTwoChanges], 'fastest')[0]?.routeId).toBe(
      'r-fast',
    );
    expect(
      sortJourneyOptions([fastButTwoChanges, fewerChangesOption], 'fewer_changes')[0]?.routeId,
    ).toBe('r-direct');
    expect(getRouteTotalStops(fastButTwoChanges)).toBe(5);
    expect(getLineBadgeStyle('pink').label).toBe('Pink Line');
    expect(formatDistanceCompact(350)).toBe('350 m');
    expect(formatDistanceCompact(1240)).toBe('1.2 km');
    expect(getGreetingKeyForHour(9)).toBe('homeGreetingMorning');
    expect(getGreetingKeyForHour(14)).toBe('homeGreetingAfternoon');
    expect(getGreetingKeyForHour(20)).toBe('homeGreetingEvening');

    useSessionStore.getState().setHomeStation({ stationId: 'st-h', label: 'Home Stop' });
    useSessionStore.getState().setPlanStations('st-a', 'st-b');
    useSessionStore.getState().swapPlanStations();
    expect(useSessionStore.getState().planFromStationId).toBe('st-b');
    expect(useSessionStore.getState().planToStationId).toBe('st-a');

    useSessionStore.getState().toggleSavedRoute(fewerChangesOption);
    expect(useSessionStore.getState().savedRoutes).toHaveLength(1);
    useSessionStore.getState().startJourney(fewerChangesOption);
    expect(useSessionStore.getState().activeJourneyOption?.routeId).toBe('r-direct');
    expect(useSessionStore.getState().journeysStartedCount).toBeGreaterThanOrEqual(1);
    useSessionStore.getState().stopJourney();
    expect(useSessionStore.getState().activeJourneyOption).toBeNull();

    const stats = computeCommuterProgress({
      hasCompletedOnboarding: true,
      hasHomeStation: true,
      hasOfficeStation: false,
      routesPlannedCount: 2,
      savedRoutesCount: 1,
      journeysStartedCount: 1,
    });
    expect(stats.xp).toBe(90);
    expect(stats.level).toBe(2);
    expect(stats.title).toBe('Route Explorer');

    expect(classifyUsAqi(38).band).toBe('good');
    expect(classifyUsAqi(180).label).toBe('Unhealthy');
    expect(classifyUsAqi(null).band).toBe('unavailable');
    expect(getAqiBadgeColors('good').accent).toBe('#16A34A');
    expect(getAqiBadgeColors('unavailable').text).toBe('#475569');

    expect(resolveApiBaseUrlFromHostUri('10.135.194.149:8081')).toBe('http://10.135.194.149:3001');
    expect(resolveApiBaseUrlFromHostUri('abc.exp.direct:80')).toBe('http://127.0.0.1:3001');
    expect(resolveApiBaseUrlFromHostUri('10.0.0.5:8081', 'https://api.metroai.in/')).toBe(
      'https://api.metroai.in',
    );
    expect(getDefaultApiBaseUrl()).toBe(DEFAULT_PRODUCTION_API_URL);
  });

  it('tracks live speed, route progress, interchange proximity, and bilingual voice prompts', () => {
    expect(formatSpeedKmh(12.5)).toEqual({
      speedKmh: 45,
      label: '45 km/h',
      isReliable: true,
    });
    expect(formatSpeedKmh(-1).isReliable).toBe(false);
    expect(formatSpeedKmh(null).label).toBe('GPS unavailable');

    expect(getLineBadgeStyle('m_01', 'Magenta Line', '#C026D3').stripe).toBe('#C026D3');

    const estProvenance = {
      confidence: 'estimated' as const,
      source: 'static_schedule' as const,
      sourceId: 'delhi-ncr:v1',
      observedAt: '2026-12-14T10:00:00.000Z',
      staleAfterMs: 300_000,
    };

    const twoLegOption: JourneyOptionDto = {
      routeId: 'dabri-ndls',
      totalEstimatedMinutes: 20,
      interchangeCount: 1,
      stepFreeVerified: true,
      fallbackMode: 'static_schedule_only',
      requiresPassengerConfirmation: true,
      degradedReasons: [],
      provenance: estProvenance,
      legs: [
        {
          legId: 'leg-1',
          mode: 'metro',
          lineId: 'magenta',
          lineName: 'Magenta Line',
          lineColorHex: '#C026D3',
          towards: 'Krishna Park Extension',
          distanceKm: 3.1,
          fromStationId: 'st-dabri',
          fromStationName: 'Dabri Mor',
          toStationId: 'st-jpw',
          toStationName: 'Janak Puri West',
          stopCount: 1,
          estimatedMinutes: 5,
          stops: [
            {
              stationId: 'st-dabri',
              name: 'Dabri Mor',
              location: { lat: 28.612, lng: 77.086 },
              cumulativeMinutes: 0,
              estimatedDwellSeconds: 0,
              stepFreeAccess: true,
            },
            {
              stationId: 'st-jpw',
              name: 'Janak Puri West',
              location: { lat: 28.6295, lng: 77.0778 },
              cumulativeMinutes: 5,
              estimatedDwellSeconds: 25,
              stepFreeAccess: true,
            },
          ],
          platformAssignment: { value: null, provenance: estProvenance },
          crowdSummary: {
            level: 'unavailable',
            isOfficialOperatorFeed: false,
            provenance: estProvenance,
          },
        },
        {
          legId: 'leg-2',
          mode: 'interchange_walk',
          lineId: null,
          fromStationId: 'st-jpw',
          fromStationName: 'Janak Puri West',
          toStationId: 'st-jpw',
          toStationName: 'Janak Puri West',
          stopCount: 0,
          estimatedMinutes: 3,
          platformAssignment: { value: null, provenance: estProvenance },
          crowdSummary: {
            level: 'unavailable',
            isOfficialOperatorFeed: false,
            provenance: estProvenance,
          },
        },
        {
          legId: 'leg-3',
          mode: 'metro',
          lineId: 'blue',
          lineName: 'Blue Line',
          lineColorHex: '#2563EB',
          towards: 'Noida Electronic City',
          distanceKm: 4.5,
          fromStationId: 'st-jpw',
          fromStationName: 'Janak Puri West',
          toStationId: 'st-rajouri',
          toStationName: 'Rajouri Garden',
          stopCount: 1,
          estimatedMinutes: 12,
          stops: [
            {
              stationId: 'st-jpw',
              name: 'Janak Puri West',
              location: { lat: 28.6295, lng: 77.0778 },
              cumulativeMinutes: 0,
              estimatedDwellSeconds: 0,
              stepFreeAccess: true,
            },
            {
              stationId: 'st-rajouri',
              name: 'Rajouri Garden',
              location: { lat: 28.649, lng: 77.122 },
              cumulativeMinutes: 12,
              estimatedDwellSeconds: 25,
              stepFreeAccess: true,
            },
          ],
          platformAssignment: { value: null, provenance: estProvenance },
          crowdSummary: {
            level: 'unavailable',
            isOfficialOperatorFeed: false,
            provenance: estProvenance,
          },
        },
      ],
    };

    const nearTransfer = matchLiveJourneyProgress({
      option: twoLegOption,
      userCoords: { lat: 28.6296, lng: 77.0779 },
      nowMs: Date.UTC(2026, 11, 14, 10, 0, 0),
    });
    expect(nearTransfer.inferenceConfidence).toBe('estimated');
    expect(nearTransfer.currentStop?.stationId).toBe('st-jpw');
    expect(nearTransfer.isApproachingInterchange).toBe(true);
    expect(nearTransfer.upcomingInterchange?.transferToLineId).toBe('blue');

    const manualUnderground = matchLiveJourneyProgress({
      option: twoLegOption,
      userCoords: null,
      manualStationId: 'st-dabri',
    });
    expect(manualUnderground.inferenceConfidence).toBe('user_confirmed');
    expect(manualUnderground.nextStop?.stationId).toBe('st-jpw');
    expect(manualUnderground.remainingStopsCount).toBe(2);

    const hiPrompt = buildInterchangeVoicePrompt({
      stationName: 'Janak Puri West',
      targetLineLabel: 'Blue Line',
      towards: 'Noida Electronic City',
      stepInstruction: 'दाएं मुड़ें।',
      locale: 'hi',
    });
    expect(hiPrompt).toContain('Janak Puri West');
    expect(hiPrompt).toContain('Blue Line');

    expect(formatStationSlugName('delhi-ncr:dabri-mor-janakpuri-south')).toBe(
      'Dabri Mor Janakpuri South',
    );
    expect(formatStationSlugName('')).toBe('');
  });

  it('supports profile registration, password login, and Face/Fingerprint biometric auth cleanly', async () => {
    const storeMap = new Map<string, string>();
    const memStorage: SecureStorageAdapter = {
      async getItem(k) {
        return storeMap.get(k) ?? null;
      },
      async setItem(k, v) {
        storeMap.set(k, v);
      },
      async deleteItem(k) {
        storeMap.delete(k);
      },
    };

    const faceAndFingerBio: BiometricAuthAdapter = {
      async hasHardware() {
        return true;
      },
      async isEnrolled() {
        return true;
      },
      async supportedTypes() {
        return [1, 2];
      },
      async authenticate() {
        return { success: true };
      },
    };

    const caps = await checkBiometricSupport(faceAndFingerBio);
    expect(caps.hasFace).toBe(true);
    expect(caps.hasFingerprint).toBe(true);
    expect(caps.label).toBe('Face ID & Fingerprint');

    const profile = await registerCommuterProfile(
      {
        fullName: 'Shibam',
        contact: 'shibam@example.com',
        password: 'secure-pin',
        enableBiometrics: true,
      },
      { storage: memStorage, biometrics: faceAndFingerBio },
    );
    expect(profile.fullName).toBe('Shibam');
    expect(profile.biometricEnabled).toBe(true);

    // Raw password is never stored directly in encrypted account record.
    const serialized = Array.from(storeMap.values()).join(' ');
    expect(serialized).not.toContain('secure-pin');

    const badLogin = await loginWithCredentials(
      { contact: 'shibam@example.com', password: 'wrong' },
      memStorage,
    );
    expect(badLogin.ok).toBe(false);

    const goodLogin = await loginWithCredentials(
      { contact: 'shibam@example.com', password: 'secure-pin' },
      memStorage,
    );
    expect(goodLogin.ok).toBe(true);

    const bioUnlock = await loginWithBiometrics({
      storage: memStorage,
      biometrics: faceAndFingerBio,
    });
    expect(bioUnlock.ok).toBe(true);

    const bioDisabled = await setProfileBiometricsEnabled(false, {
      storage: memStorage,
      biometrics: faceAndFingerBio,
    });
    expect(bioDisabled.ok).toBe(true);
    if (bioDisabled.ok) {
      expect(bioDisabled.profile.biometricEnabled).toBe(false);
    }

    const lockedAfterDisable = await loginWithBiometrics({
      storage: memStorage,
      biometrics: faceAndFingerBio,
    });
    expect(lockedAfterDisable.ok).toBe(false);
    expect(formatBiometricErrorMessage('user_cancel')).toContain('Verification paused');
    expect(formatBiometricErrorMessage('lockout')).toContain('PIN');
  });

  it('buckets minor GPS jitter cleanly and filters prefetched station directory in memory', () => {
    const first = bucketCoords({ lat: 28.63281, lng: 77.21971 }, NEARBY_COORD_BUCKET_STEP);
    const jittered = bucketCoords({ lat: 28.63289, lng: 77.21969 }, NEARBY_COORD_BUCKET_STEP);
    expect(first).toEqual(jittered);

    const directory = [
      {
        stationId: 'delhi:rajiv-chowk',
        cityCode: 'delhi-ncr',
        name: 'Rajiv Chowk',
        lineIds: ['yellow', 'blue'],
        lineBadges: [{ lineId: 'yellow', name: 'Yellow Line', colorHex: '#EAB308' }],
        location: { lat: 28.6328, lng: 77.2197 },
        stepFreeAccess: true,
        hasLifts: true,
        hasTactilePaving: true,
        datasetVersion: 'v1',
      },
      {
        stationId: 'delhi:chandni-chowk',
        cityCode: 'delhi-ncr',
        name: 'Chandni Chowk',
        lineIds: ['yellow'],
        location: { lat: 28.6579, lng: 77.2301 },
        stepFreeAccess: false,
        hasLifts: false,
        hasTactilePaving: true,
        datasetVersion: 'v1',
      },
    ];

    const byName = filterStationsLocally(directory, { query: 'rajiv', limit: 10 });
    expect(byName).toHaveLength(1);
    expect(byName[0]?.stationId).toBe('delhi:rajiv-chowk');

    const byId = filterStationsLocally(directory, { query: 'chandni-chowk', limit: 10 });
    expect(byId.map((s) => s.stationId)).toEqual(['delhi:chandni-chowk']);

    const accessibleOnly = filterStationsLocally(directory, {
      query: 'yellow',
      stepFreeOnly: true,
      limit: 10,
    });
    expect(accessibleOnly.map((s) => s.stationId)).toEqual(['delhi:rajiv-chowk']);
  });

  it('computes reached (colored) vs upcoming (grey) route progress and shortest-path indoor map steps', () => {
    const prov = {
      confidence: 'estimated' as const,
      source: 'static_schedule' as const,
      sourceId: 'test-route',
      observedAt: new Date().toISOString(),
    };
    const crowdUnavailable = {
      level: 'unavailable' as const,
      isOfficialOperatorFeed: false,
      provenance: prov,
    };
    const mockOption: JourneyOptionDto = {
      routeId: 'r-color-test',
      totalEstimatedMinutes: 20,
      interchangeCount: 1,
      stepFreeVerified: true,
      fallbackMode: 'static_schedule_only',
      requiresPassengerConfirmation: false,
      degradedReasons: [],
      provenance: prov,
      legs: [
        {
          legId: 'leg-1',
          mode: 'metro',
          lineId: 'magenta',
          lineName: 'Magenta Line',
          lineColorHex: '#C026D3',
          fromStationId: 's1',
          fromStationName: 'Dashrathpuri',
          toStationId: 's2',
          toStationName: 'Janakpuri West',
          stopCount: 1,
          estimatedMinutes: 8,
          crowdSummary: crowdUnavailable,
          platformAssignment: { value: '1', provenance: prov },
          stops: [
            {
              stationId: 's1',
              name: 'Dashrathpuri',
              location: { lat: 28.601, lng: 77.084 },
              cumulativeMinutes: 0,
              estimatedDwellSeconds: 0,
              stepFreeAccess: true,
            },
            {
              stationId: 's2',
              name: 'Janakpuri West',
              location: { lat: 28.629, lng: 77.077 },
              cumulativeMinutes: 8,
              estimatedDwellSeconds: 30,
              stepFreeAccess: true,
            },
          ],
        },
        {
          legId: 'walk-1',
          mode: 'interchange_walk',
          lineId: null,
          fromStationId: 's2',
          fromStationName: 'Janakpuri West',
          toStationId: 's2',
          toStationName: 'Janakpuri West',
          stopCount: 0,
          estimatedMinutes: 4,
          crowdSummary: crowdUnavailable,
          platformAssignment: { value: null, provenance: prov },
        },
        {
          legId: 'leg-2',
          mode: 'metro',
          lineId: 'blue',
          lineName: 'Blue Line',
          lineColorHex: '#2563EB',
          fromStationId: 's2',
          fromStationName: 'Janakpuri West',
          toStationId: 's3',
          toStationName: 'Rajouri Garden',
          stopCount: 1,
          estimatedMinutes: 8,
          crowdSummary: crowdUnavailable,
          platformAssignment: { value: '2', provenance: prov },
          stops: [
            {
              stationId: 's2',
              name: 'Janakpuri West',
              location: { lat: 28.629, lng: 77.077 },
              cumulativeMinutes: 0,
              estimatedDwellSeconds: 0,
              stepFreeAccess: true,
            },
            {
              stationId: 's3',
              name: 'Rajouri Garden',
              location: { lat: 28.649, lng: 77.122 },
              cumulativeMinutes: 8,
              estimatedDwellSeconds: 25,
              stepFreeAccess: true,
            },
          ],
        },
      ],
    };

    const unreached = computeRouteStopStatuses(mockOption, null);
    expect(unreached.hasTrackedPosition).toBe(false);
    expect(unreached.getStopStatus(0, 's1')).toBe('upcoming');
    expect(unreached.getStopStatus(2, 's3')).toBe('upcoming');

    const mid = computeRouteStopStatuses(mockOption, 's2');
    expect(mid.getStopStatus(0, 's1')).toBe('reached');
    expect(mid.getStopStatus(0, 's2')).toBe('current');
    expect(mid.getStopStatus(2, 's3')).toBe('upcoming');
    expect(mid.getLegBannerStatus(0)).toBe('current');
    expect(mid.getLegBannerStatus(2)).toBe('current');

    const interchangePlan = buildIndoorShortestPathPlan({
      stationName: 'Janakpuri West',
      fromLineLabel: 'Magenta Line',
      toLineLabel: 'Blue Line',
      isInterchange: true,
      towards: 'Noida Electronic City',
      walkMinutes: 4,
      stepFree: true,
      gates: [],
      mode: 'transfer_or_exit',
    });
    expect(interchangePlan.sourceKind).toBe('estimated_layout');
    expect(interchangePlan.nodes.length).toBeGreaterThanOrEqual(4);
    expect(interchangePlan.decoyEdges.length).toBeGreaterThan(0);
    expect(interchangePlan.steps.some((s) => s.distanceMeters === 20)).toBe(true);

    const cabPlan = buildIndoorShortestPathPlan({
      stationName: 'Rajouri Garden',
      fromLineLabel: 'Blue Line',
      toLineLabel: 'Blue Line',
      isInterchange: false,
      towards: null,
      walkMinutes: 3,
      stepFree: false,
      gates: [{ gateId: 'g1', label: 'Gate 2 (Main Road)', stepFree: true }],
      mode: 'cab_pickup',
    });
    const finalCabStep = cabPlan.steps[cabPlan.steps.length - 1];
    expect(finalCabStep).toBeDefined();
    if (finalCabStep) {
      const cabFinalHi = getStepTextByLocale(finalCabStep, 'hi');
      expect(cabFinalHi.voice).toContain('कैब');
    }

    const notif = buildLiveJourneyNotificationContent({
      liveMatch: {
        timelineStops: [
          {
            key: 's1',
            legIndex: 0,
            legMode: 'metro',
            lineId: 'blue',
            lineName: 'Blue Line',
            lineColorHex: '#2563EB',
            towards: 'Dwarka',
            stationId: 's1',
            name: 'Rajiv Chowk',
            location: { lat: 28.6328, lng: 77.2197 },
            cumulativeRouteMinutes: 0,
            estimatedDwellSeconds: 0,
            gates: [],
            isInterchangeHere: false,
            transferToLineId: null,
            transferToLineName: null,
            transferToLineColorHex: null,
            transferToTowards: null,
            transferWalkMinutes: 0,
          },
          {
            key: 's2',
            legIndex: 0,
            legMode: 'metro',
            lineId: 'blue',
            lineName: 'Blue Line',
            lineColorHex: '#2563EB',
            towards: 'Dwarka',
            stationId: 's2',
            name: 'Janakpuri West',
            location: { lat: 28.629, lng: 77.077 },
            cumulativeRouteMinutes: 18,
            estimatedDwellSeconds: 25,
            gates: [],
            isInterchangeHere: false,
            transferToLineId: null,
            transferToLineName: null,
            transferToLineColorHex: null,
            transferToTowards: null,
            transferWalkMinutes: 0,
          },
        ],
        currentStopIndex: 0,
        currentStop: {
          key: 's1',
          legIndex: 0,
          legMode: 'metro',
          lineId: 'blue',
          lineName: 'Blue Line',
          lineColorHex: '#2563EB',
          towards: 'Dwarka',
          stationId: 's1',
          name: 'Rajiv Chowk',
          location: { lat: 28.6328, lng: 77.2197 },
          cumulativeRouteMinutes: 0,
          estimatedDwellSeconds: 0,
          gates: [],
          isInterchangeHere: false,
          transferToLineId: null,
          transferToLineName: null,
          transferToLineColorHex: null,
          transferToTowards: null,
          transferWalkMinutes: 0,
        },
        nextStop: {
          key: 's2',
          legIndex: 0,
          legMode: 'metro',
          lineId: 'blue',
          lineName: 'Blue Line',
          lineColorHex: '#2563EB',
          towards: 'Dwarka',
          stationId: 's2',
          name: 'Janakpuri West',
          location: { lat: 28.629, lng: 77.077 },
          cumulativeRouteMinutes: 18,
          estimatedDwellSeconds: 25,
          gates: [],
          isInterchangeHere: false,
          transferToLineId: null,
          transferToLineName: null,
          transferToLineColorHex: null,
          transferToTowards: null,
          transferWalkMinutes: 0,
        },
        upcomingInterchange: null,
        isApproachingInterchange: false,
        distanceToCurrentMeters: 120,
        inferenceConfidence: 'estimated',
        remainingStopsCount: 1,
        remainingMinutesEstimate: 18,
        destinationEtaClock: '06:20 PM',
        nextStopEtaMinutes: 18,
      },
      userCoords: { lat: 28.6328, lng: 77.2197 },
      speedMps: 12,
      locale: 'en',
    });
    expect(notif.sticky).toBe(true);
    expect(notif.title).toContain('Janakpuri West');
    expect(notif.body).toContain('43 km/h');

    const weatherAlert = buildWeatherNotificationContent({
      cityName: 'Delhi NCR',
      weather: { temperatureC: 39, condition: 'clear', observedAt: new Date().toISOString() },
      locale: 'hi',
    });
    expect(weatherAlert?.title).toContain('39°C');

    const joke = pickRandomCommuterJoke('hi', 0.25);
    expect(joke.channelId).toBe('commuter-fun');
    expect(joke.body.length).toBeGreaterThan(10);

    const delhiSampleStations = [
      {
        stationId: 'delhi:khan-market',
        cityCode: 'delhi-ncr',
        name: 'Khan Market',
        lineIds: ['violet'],
        location: { lat: 28.6001, lng: 77.227 },
        stepFreeAccess: true,
        hasLifts: true,
        hasTactilePaving: true,
        datasetVersion: 'v1',
      },
      {
        stationId: 'delhi:dwarka',
        cityCode: 'delhi-ncr',
        name: 'Dwarka',
        lineIds: ['blue'],
        location: { lat: 28.6156, lng: 77.0219 },
        stepFreeAccess: true,
        hasLifts: true,
        hasTactilePaving: true,
        datasetVersion: 'v1',
      },
    ];
    const indiaGateMatch = matchCuratedLandmarkForCity(
      'india gate',
      'delhi-ncr',
      delhiSampleStations,
      false,
    );
    expect(indiaGateMatch?.placeName).toContain('India Gate');
    expect(indiaGateMatch?.nearestStations[0]?.station.stationId).toBe('delhi:khan-market');
    expect(indiaGateMatch?.nearestStations[0]?.autoMinutes).toBeGreaterThan(0);
  });

  it('checks OTA updates and triggers download + auto-reload when available', async () => {
    const phases: OtaUpdatePhase[] = [];
    let reloaded = false;
    const otaAdapter: UpdatesAdapter = {
      isEnabled: true,
      channel: 'preview',
      runtimeVersion: '0.1.0',
      updateId: null,
      async checkForUpdateAsync() {
        return { isAvailable: true };
      },
      async fetchUpdateAsync() {
        return { isNew: true };
      },
      async reloadAsync() {
        reloaded = true;
      },
    };
    const finalPhase = await runOtaCheckAndUpdateFlow(otaAdapter, {
      isDev: false,
      restartDelayMs: 0,
      onPhaseChange: (p) => phases.push(p),
    });
    expect(finalPhase).toBe('restarting');
    expect(phases).toEqual(['checking', 'downloading', 'restarting']);
    expect(reloaded).toBe(true);
  });

  it('defaults themeMode to light for iOS/Android glass parity and toggles cleanly', () => {
    useSessionStore.setState({ themeMode: 'light' });
    expect(useSessionStore.getState().themeMode).toBe('light');
    useSessionStore.getState().setThemeMode('dark');
    expect(useSessionStore.getState().themeMode).toBe('dark');
    useSessionStore.getState().setThemeMode('system');
    expect(useSessionStore.getState().themeMode).toBe('system');
    useSessionStore.getState().setThemeMode('light');
  });

  it('hydrates completed onboarding and city/theme preferences across relaunches', async () => {
    const storeMap = new Map<string, string>();
    const storage: SecureStorageAdapter = {
      async getItem(key) {
        return storeMap.get(key) ?? null;
      },
      async setItem(key, value) {
        storeMap.set(key, value);
      },
      async deleteItem(key) {
        storeMap.delete(key);
      },
    };
    await storage.setItem(
      'metroai_ui_prefs_v1',
      JSON.stringify({
        hasCompletedOnboarding: true,
        selectedCityCode: 'mumbai',
        hasManualCitySelection: true,
        locale: 'hi',
        themeMode: 'light',
      }),
    );
    useSessionStore.setState({
      hasCompletedOnboarding: false,
      hasHydratedPreferences: false,
      selectedCityCode: 'delhi-ncr',
    });

    await useSessionStore.getState().hydratePreferences(storage);
    expect(useSessionStore.getState().hasHydratedPreferences).toBe(true);
    expect(useSessionStore.getState().hasCompletedOnboarding).toBe(true);
    expect(useSessionStore.getState().selectedCityCode).toBe('mumbai');
    expect(useSessionStore.getState().locale).toBe('hi');
  });

  it('evaluates live Metro running, closing-soon, and closed next-train countdown in city timezone', () => {
    // 12:30 PM IST (07:00 UTC) -> running
    const running = evaluateMetroServiceStatus({
      firstTrainTime: '06:00',
      lastTrainTime: '23:00',
      now: new Date('2026-12-15T07:00:00.000Z'),
      timeZone: 'Asia/Kolkata',
    });
    expect(running.state).toBe('running');
    expect(running.badgeLabel).toBe('Metro Running');
    expect(running.countdownLabel).toBe('Till 11:00 PM');

    // 10:45 PM IST (17:15 UTC) -> closing soon
    const closingSoon = evaluateMetroServiceStatus({
      firstTrainTime: '06:00',
      lastTrainTime: '23:00',
      now: new Date('2026-12-15T17:15:00.000Z'),
      timeZone: 'Asia/Kolkata',
    });
    expect(closingSoon.state).toBe('closing_soon');
    expect(closingSoon.countdownLabel).toBe('Closes in 15m');

    // 01:15 AM IST (prev day 19:45 UTC) -> closed, starts in 4h 45m
    const closedNight = evaluateMetroServiceStatus({
      firstTrainTime: '06:00',
      lastTrainTime: '23:00',
      now: new Date('2026-12-14T19:45:00.000Z'),
      timeZone: 'Asia/Kolkata',
    });
    expect(closedNight.state).toBe('closed');
    expect(closedNight.countdownLabel).toBe('Starts in 4h 45m');
    expect(closedNight.headline).toContain('6:00 AM');

    // Post-midnight wrap window (05:30–00:34 at 00:20 AM IST -> 18:50 UTC)
    const midnightWrap = evaluateMetroServiceStatus({
      firstTrainTime: '05:30',
      lastTrainTime: '00:34',
      now: new Date('2026-12-14T18:50:00.000Z'),
      timeZone: 'Asia/Kolkata',
    });
    expect(midnightWrap.state).toBe('closing_soon');
    expect(midnightWrap.countdownLabel).toBe('Closes in 14m');
  });

  it('retries transient GET failures smoothly before surfacing offline errors', async () => {
    let calls = 0;
    const flakyClient = createApiClient({
      baseUrl: 'https://metro-api.vercel.app',
      getRetryCount: 1,
      fetchImpl: async () => {
        calls += 1;
        if (calls === 1) {
          throw new TypeError('Network request failed');
        }
        return new Response(
          JSON.stringify({
            data: [],
            meta: {
              requestId: 'req-1',
              timestamp: '2026-12-15T00:00:00.000Z',
              apiVersion: 'v1',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      },
    });
    const res = await flakyClient.request('/v1/cities', ListCitiesResponseSchema);
    expect(calls).toBe(2);
    expect(res.data).toEqual([]);
  });

  it('gracefully shows stations when GTFS lacks stepFreeAccess metadata', () => {
    const gtfsWithoutWheelchair = [
      {
        stationId: 'delhi-ncr:dashrath-puri',
        cityCode: 'delhi-ncr',
        name: 'Dashrath Puri',
        lineIds: ['delhi-ncr:magenta'],
        location: { lat: 28.6045, lng: 77.081 },
        stepFreeAccess: false,
        hasLifts: false,
        hasTactilePaving: false,
        datasetVersion: 'open-gtfs-2026.12',
      },
      {
        stationId: 'delhi-ncr:dabri-mor',
        cityCode: 'delhi-ncr',
        name: 'Dabri Mor',
        lineIds: ['delhi-ncr:magenta'],
        location: { lat: 28.612, lng: 77.084 },
        stepFreeAccess: false,
        hasLifts: false,
        hasTactilePaving: false,
        datasetVersion: 'open-gtfs-2026.12',
      },
    ];

    const fallbackResults = filterStationsLocally(gtfsWithoutWheelchair, {
      stepFreeOnly: true,
      limit: 10,
    });
    expect(fallbackResults.length).toBe(2);

    const mixedWithVerified = [
      ...gtfsWithoutWheelchair,
      {
        stationId: 'delhi-ncr:rajiv-chowk',
        cityCode: 'delhi-ncr',
        name: 'Rajiv Chowk',
        lineIds: ['delhi-ncr:blue'],
        location: { lat: 28.6328, lng: 77.2197 },
        stepFreeAccess: true,
        hasLifts: true,
        hasTactilePaving: true,
        datasetVersion: 'open-gtfs-2026.12',
      },
    ];
    const strictResults = filterStationsLocally(mixedWithVerified, {
      stepFreeOnly: true,
      limit: 10,
    });
    expect(strictResults.map((s) => s.stationId)).toEqual(['delhi-ncr:rajiv-chowk']);
  });

  it('persists signed-in account across restarts and locks behind Face/Fingerprint until unlocked', async () => {
    const storeMap = new Map<string, string>();
    const storage: SecureStorageAdapter = {
      async getItem(key) {
        return storeMap.get(key) ?? null;
      },
      async setItem(key, value) {
        storeMap.set(key, value);
      },
      async deleteItem(key) {
        storeMap.delete(key);
      },
    };
    const biometrics: BiometricAuthAdapter = {
      async hasHardware() {
        return true;
      },
      async isEnrolled() {
        return true;
      },
      async supportedTypes() {
        return [1, 2];
      },
      async authenticate() {
        return { success: true };
      },
    };

    const profile = await registerCommuterProfile(
      {
        fullName: 'Shibam Mohanty',
        contact: '9876543210',
        password: 'pin1234',
        enableBiometrics: true,
      },
      { storage, biometrics },
    );
    expect(profile.biometricEnabled).toBe(true);

    // Simulate cold restart where Zustand store resets to initial state
    useSessionStore.setState({
      authUser: null,
      authLockPending: false,
      hasHydratedPreferences: false,
    });
    await useSessionStore.getState().hydratePreferences(storage);
    expect(useSessionStore.getState().authUser?.fullName).toBe('Shibam Mohanty');
    expect(useSessionStore.getState().authLockPending).toBe(true);

    useSessionStore.getState().unlockAuthSession();
    expect(useSessionStore.getState().authLockPending).toBe(false);

    // Explicit sign-out clears active session across subsequent restarts
    await signOutAuthSession(storage);
    useSessionStore.setState({
      authUser: null,
      authLockPending: false,
      hasHydratedPreferences: false,
    });
    await useSessionStore.getState().hydratePreferences(storage);
    expect(useSessionStore.getState().authUser).toBeNull();
    expect(useSessionStore.getState().authLockPending).toBe(false);
  });

  it('projects route coordinates & live GPS into bounded map viewport accurately', () => {
    const [p0, p1, p2] = projectGeoPointsToViewport([
      { lat: 28.6045, lng: 77.081 },
      { lat: 28.6328, lng: 77.2197 },
      null,
    ]);
    expect(p0).not.toBeNull();
    expect(p1).not.toBeNull();
    expect(p2).toBeNull();
    if (!p0 || !p1) {
      throw new Error('Expected valid projected map coordinates');
    }
    expect(p0.x).toBeLessThan(p1.x);
    expect(p0.y).toBeGreaterThan(p1.y);
  });

  it('parses 12:14 AM midnight close cleanly and resolves directional platform numbers', () => {
    // 02:19 AM IST (20:49 UTC prev day) with GTFS 12:14 AM midnight close -> 6:00 AM - 12:14 AM, starts in 3h 41m
    const status = evaluateMetroServiceStatus({
      firstTrainTime: '06:00 AM',
      lastTrainTime: '12:14 AM',
      now: new Date('2026-12-14T20:49:00.000Z'),
      timeZone: 'Asia/Kolkata',
    });
    expect(status.state).toBe('closed');
    expect(status.lastTrain12h).toBe('12:14 AM');
    expect(status.countdownLabel).toBe('Starts in 3h 41m');

    const pf = resolveLegPlatformDisplay(
      {
        legId: 'leg-1',
        mode: 'metro',
        lineId: 'delhi-ncr:magenta',
        fromStationId: 'delhi-ncr:dashrath-puri',
        fromStationName: 'Dashrath Puri',
        toStationId: 'delhi-ncr:janakpuri-west',
        toStationName: 'Janakpuri West',
        stopCount: 2,
        estimatedMinutes: 6,
        platformAssignment: {
          value: null,
          provenance: {
            confidence: 'unavailable',
            source: 'static_schedule',
            sourceId: 'fixture',
            observedAt: '2026-12-14T00:00:00.000Z',
          },
        },
        crowdSummary: {
          level: 'moderate',
          isOfficialOperatorFeed: false,
          provenance: {
            confidence: 'estimated',
            source: 'static_schedule',
            sourceId: 'fixture',
            observedAt: '2026-12-14T00:00:00.000Z',
          },
        },
      },
      [
        {
          stationId: 'delhi-ncr:dashrath-puri',
          cityCode: 'delhi-ncr',
          name: 'Dashrath Puri',
          lineIds: ['delhi-ncr:blue', 'delhi-ncr:magenta'],
          location: { lat: 28.6045, lng: 77.081 },
          stepFreeAccess: false,
          hasLifts: false,
          hasTactilePaving: false,
          datasetVersion: 'open-gtfs-2026.12',
        },
      ],
    );
    expect(pf.shortLabel).toBe('PF 3 (Est.)');
  });

  it('computes key-free ArcGIS street tiles, centered GPS tracking, and drag pan math', () => {
    const layout = computeSlippyMapLayout({
      points: [
        { lat: 28.6045, lng: 77.081 },
        { lat: 28.6328, lng: 77.2197 },
      ],
      width: 348,
      height: 220,
      dark: false,
    });
    expect(layout.zoom).toBeGreaterThanOrEqual(10);
    expect(layout.zoom).toBeLessThanOrEqual(15);
    expect(layout.center).not.toBeNull();
    expect(layout.tiles.length).toBeGreaterThan(0);
    expect(layout.tiles[0]?.url).toContain(
      'server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/',
    );
    expect(layout.points[0]).not.toBeNull();
    expect(layout.points[1]).not.toBeNull();

    const userCentered = computeSlippyMapLayout({
      points: [
        { lat: 28.6045, lng: 77.081 },
        { lat: 28.6328, lng: 77.2197 },
      ],
      width: 348,
      height: 220,
      centerOverride: { lat: 28.6045, lng: 77.081 },
      fixedZoom: 14,
    });
    expect(userCentered.zoom).toBe(14);
    expect(userCentered.points[0]?.x).toBe(174);
    expect(userCentered.points[0]?.y).toBe(110);

    const panned = shiftGeoCenterByPixels({ lat: 28.6045, lng: 77.081 }, 60, -40, 14);
    expect(panned.lng).toBeLessThan(77.081);
    expect(panned.lat).toBeLessThan(28.6045);
  });

  it('tracks live walking covered vs remaining meters, off-route deviation, and grey/blue polyline split', () => {
    const start = { lat: 28.604, lng: 77.081 };
    const dest = { lat: 28.6049, lng: 77.081 }; // ~100m due north
    const mid = { lat: 28.60445, lng: 77.081 }; // ~50m walked on track

    const onTrack = computeLiveWalkTracking({
      startCoords: start,
      currentCoords: mid,
      destinationCoords: dest,
      trailPoints: [start, mid],
      nominalPlanMeters: 100,
    });
    expect(onTrack.status).toBe('on_track');
    expect(onTrack.coveredMeters).toBeGreaterThan(35);
    expect(onTrack.remainingMeters).toBeGreaterThan(35);
    expect(onTrack.remainingMeters).toBeLessThan(65);
    expect(onTrack.progressFraction).toBeGreaterThan(0.35);

    const offRoute = computeLiveWalkTracking({
      startCoords: start,
      currentCoords: { lat: 28.6036, lng: 77.081 }, // walked ~44m backwards (wrong direction)
      destinationCoords: dest,
      trailPoints: [start],
      nominalPlanMeters: 100,
    });
    expect(offRoute.status).toBe('off_route');

    const arrived = computeLiveWalkTracking({
      startCoords: start,
      currentCoords: dest,
      destinationCoords: dest,
      trailPoints: [start, mid, dest],
      nominalPlanMeters: 100,
    });
    expect(arrived.status).toBe('arrived');

    const split = splitPolylineByProgress(
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      0.4,
    );
    expect(split.currentPoint).toEqual({ x: 40, y: 0 });
    expect(split.coveredPoints).toEqual([
      { x: 0, y: 0 },
      { x: 40, y: 0 },
    ]);
    expect(split.remainingPoints).toEqual([
      { x: 40, y: 0 },
      { x: 100, y: 0 },
    ]);
  });
});
