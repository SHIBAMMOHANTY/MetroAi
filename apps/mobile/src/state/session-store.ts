import type { JourneyOptionDto } from '@metroai/contracts';
import {
  SUPPORTED_LOCALE_OPTIONS,
  type LocationPermissionState,
  type SupportedLocale,
  type UpdateFrequencyTier,
} from '@metroai/domain';
import { create } from 'zustand';
import { z } from 'zod';
import type { InterchangeGuideTarget } from '../features/indoor/shortest-path-map';
import {
  expoSecureStorageAdapter,
  restoreActiveAuthSession,
  setAuthSessionActive,
  signOutAuthSession,
  type PublicUserProfile,
  type SecureStorageAdapter,
} from '../services/auth-service';

export type AppThemeMode = 'light' | 'dark' | 'system';

const PREFS_STORAGE_KEY = 'metroai_ui_prefs_v1';

const ShortcutSchema = z.object({
  stationId: z.string().min(1),
  label: z.string().min(1),
});

const SUPPORTED_LOCALES = SUPPORTED_LOCALE_OPTIONS.map((o) => o.code) as [
  SupportedLocale,
  ...SupportedLocale[],
];

const PersistedPreferencesSchema = z.object({
  hasCompletedOnboarding: z.boolean().optional(),
  selectedCityCode: z.string().min(1).optional(),
  hasManualCitySelection: z.boolean().optional(),
  locale: z.enum(SUPPORTED_LOCALES).optional(),
  themeMode: z.enum(['light', 'dark', 'system']).optional(),
  updateFrequencyTier: z.enum(['battery_saver', 'balanced', 'live_active']).optional(),
  requireStepFree: z.boolean().optional(),
  homeStation: ShortcutSchema.nullable().optional(),
  officeStation: ShortcutSchema.nullable().optional(),
});

export interface SavedStationShortcut {
  readonly stationId: string;
  readonly label: string;
}

export interface CachedCoordsState {
  readonly lat: number;
  readonly lng: number;
  readonly speedMps: number | null;
  readonly updatedAt: number;
}

export interface OnboardingConsentChoices {
  readonly locationPermissionState: LocationPermissionState;
  readonly notificationsOptIn: boolean;
  readonly cameraOptIn: boolean;
}

interface SessionUiState {
  readonly selectedCityCode: string;
  readonly hasManualCitySelection: boolean;
  readonly locale: SupportedLocale;
  readonly themeMode: AppThemeMode;
  readonly updateFrequencyTier: UpdateFrequencyTier;
  readonly requireStepFree: boolean;
  readonly prefer2DFallback: boolean;
  readonly userConfirmedStationId: string | null;
  readonly hasCompletedOnboarding: boolean;
  readonly locationPermissionState: LocationPermissionState;
  readonly notificationsOptIn: boolean;
  readonly cameraOptIn: boolean;
  readonly homeStation: SavedStationShortcut | null;
  readonly officeStation: SavedStationShortcut | null;
  readonly planFromStationId: string;
  readonly planToStationId: string;
  readonly selectedRouteOption: JourneyOptionDto | null;
  readonly activeJourneyOption: JourneyOptionDto | null;
  readonly savedRoutes: readonly JourneyOptionDto[];
  readonly routesPlannedCount: number;
  readonly journeysStartedCount: number;
  readonly authUser: PublicUserProfile | null;
  readonly authLockPending: boolean;
  readonly lastKnownCoords: CachedCoordsState | null;
  readonly interchangeGuideTarget: InterchangeGuideTarget | null;
  readonly voiceGuidanceEnabled: boolean;
  readonly promptedInterchangeKeys: readonly string[];
  readonly hasHydratedPreferences: boolean;
  hydratePreferences(storage?: SecureStorageAdapter): Promise<void>;
  setLastKnownCoords(coords: CachedCoordsState | null): void;
  openInterchangeGuide(target: InterchangeGuideTarget): void;
  closeInterchangeGuide(): void;
  toggleVoiceGuidance(): void;
  markInterchangePrompted(key: string): void;
  resetPromptedInterchanges(): void;
  setSelectedCityCode(cityCode: string, manual?: boolean): void;
  setLocale(locale: SupportedLocale): void;
  setThemeMode(mode: AppThemeMode): void;
  setUpdateFrequencyTier(tier: UpdateFrequencyTier): void;
  setRequireStepFree(value: boolean): void;
  setPrefer2DFallback(value: boolean): void;
  setNotificationsOptIn(value: boolean): void;
  confirmStation(stationId: string | null): void;
  setHomeStation(shortcut: SavedStationShortcut | null): void;
  setOfficeStation(shortcut: SavedStationShortcut | null): void;
  setPlanStations(fromStationId: string, toStationId: string): void;
  swapPlanStations(): void;
  recordRoutePlanned(): void;
  selectRouteOption(option: JourneyOptionDto | null): void;
  startJourney(option: JourneyOptionDto): void;
  stopJourney(): void;
  toggleSavedRoute(option: JourneyOptionDto): void;
  setAuthUser(user: PublicUserProfile | null): void;
  unlockAuthSession(): void;
  signOut(): Promise<void>;
  completeOnboarding(choices?: Partial<OnboardingConsentChoices>): void;
  resetOnboarding(): void;
}

/**
 * Stores transient client UI state only. Server transit data belongs in TanStack Query.
 */
export const useSessionStore = create<SessionUiState>((set) => ({
  selectedCityCode: 'delhi-ncr',
  hasManualCitySelection: false,
  locale: 'en',
  themeMode: 'light',
  updateFrequencyTier: 'balanced',
  requireStepFree: false,
  prefer2DFallback: true,
  userConfirmedStationId: null,
  hasCompletedOnboarding: false,
  locationPermissionState: 'undetermined',
  notificationsOptIn: false,
  cameraOptIn: false,
  homeStation: null,
  officeStation: null,
  planFromStationId: '',
  planToStationId: '',
  selectedRouteOption: null,
  activeJourneyOption: null,
  savedRoutes: [],
  routesPlannedCount: 0,
  journeysStartedCount: 0,
  authUser: null,
  authLockPending: false,
  lastKnownCoords: null,
  interchangeGuideTarget: null,
  voiceGuidanceEnabled: true,
  promptedInterchangeKeys: [],
  hasHydratedPreferences: false,
  hydratePreferences: async (storage = expoSecureStorageAdapter) => {
    try {
      const [raw, restoredAuth] = await Promise.all([
        storage.getItem(PREFS_STORAGE_KEY),
        restoreActiveAuthSession(storage),
      ]);
      const authPatch =
        restoredAuth.signedIn && restoredAuth.profile
          ? {
              authUser: restoredAuth.profile,
              authLockPending: restoredAuth.requiresBiometricUnlock,
            }
          : {};
      if (raw) {
        const parsedJson: unknown = JSON.parse(raw);
        const parsed = PersistedPreferencesSchema.safeParse(parsedJson);
        if (parsed.success) {
          const data = parsed.data;
          set((state) => ({
            ...authPatch,
            hasCompletedOnboarding: data.hasCompletedOnboarding ?? state.hasCompletedOnboarding,
            selectedCityCode: data.selectedCityCode ?? state.selectedCityCode,
            hasManualCitySelection: data.hasManualCitySelection ?? state.hasManualCitySelection,
            locale: data.locale ?? state.locale,
            themeMode: data.themeMode ?? state.themeMode,
            updateFrequencyTier: data.updateFrequencyTier ?? state.updateFrequencyTier,
            requireStepFree: data.requireStepFree ?? state.requireStepFree,
            homeStation: data.homeStation !== undefined ? data.homeStation : state.homeStation,
            officeStation:
              data.officeStation !== undefined ? data.officeStation : state.officeStation,
            hasHydratedPreferences: true,
          }));
          return;
        }
      }
      if (Object.keys(authPatch).length > 0) {
        set({ ...authPatch, hasHydratedPreferences: true });
        return;
      }
    } catch {
      // Ignore corrupt persisted preference payloads and continue with defaults.
    }
    set({ hasHydratedPreferences: true });
  },
  setLastKnownCoords: (lastKnownCoords) => set({ lastKnownCoords }),
  openInterchangeGuide: (interchangeGuideTarget) => set({ interchangeGuideTarget }),
  closeInterchangeGuide: () => set({ interchangeGuideTarget: null }),
  toggleVoiceGuidance: () =>
    set((state) => ({ voiceGuidanceEnabled: !state.voiceGuidanceEnabled })),
  markInterchangePrompted: (key) =>
    set((state) =>
      state.promptedInterchangeKeys.includes(key)
        ? state
        : { promptedInterchangeKeys: [...state.promptedInterchangeKeys, key] },
    ),
  resetPromptedInterchanges: () => set({ promptedInterchangeKeys: [] }),
  setSelectedCityCode: (selectedCityCode, manual = true) => {
    set({ selectedCityCode, hasManualCitySelection: manual });
    void persistCurrentPreferences();
  },
  setLocale: (locale) => {
    set({ locale });
    void persistCurrentPreferences();
  },
  setThemeMode: (themeMode) => {
    set({ themeMode });
    void persistCurrentPreferences();
  },
  setUpdateFrequencyTier: (updateFrequencyTier) => {
    set({ updateFrequencyTier });
    void persistCurrentPreferences();
  },
  setRequireStepFree: (requireStepFree) => {
    set({ requireStepFree });
    void persistCurrentPreferences();
  },
  setPrefer2DFallback: (prefer2DFallback) => set({ prefer2DFallback }),
  setNotificationsOptIn: (notificationsOptIn) => set({ notificationsOptIn }),
  confirmStation: (userConfirmedStationId) => set({ userConfirmedStationId }),
  setHomeStation: (homeStation) => {
    set({ homeStation });
    void persistCurrentPreferences();
  },
  setOfficeStation: (officeStation) => {
    set({ officeStation });
    void persistCurrentPreferences();
  },
  setPlanStations: (planFromStationId, planToStationId) =>
    set({ planFromStationId, planToStationId }),
  swapPlanStations: () =>
    set((state) => ({
      planFromStationId: state.planToStationId,
      planToStationId: state.planFromStationId,
    })),
  recordRoutePlanned: () => set((state) => ({ routesPlannedCount: state.routesPlannedCount + 1 })),
  selectRouteOption: (selectedRouteOption) =>
    set((state) => ({
      selectedRouteOption,
      userConfirmedStationId:
        state.selectedRouteOption?.routeId === selectedRouteOption?.routeId
          ? state.userConfirmedStationId
          : null,
    })),
  startJourney: (activeJourneyOption) =>
    set((state) => ({
      activeJourneyOption,
      promptedInterchangeKeys: [],
      userConfirmedStationId:
        state.selectedRouteOption?.routeId === activeJourneyOption.routeId
          ? state.userConfirmedStationId
          : null,
      journeysStartedCount: state.journeysStartedCount + 1,
    })),
  stopJourney: () =>
    set({
      activeJourneyOption: null,
      promptedInterchangeKeys: [],
      userConfirmedStationId: null,
    }),
  toggleSavedRoute: (option) =>
    set((state) => {
      const exists = state.savedRoutes.some((r) => r.routeId === option.routeId);
      if (exists) {
        return {
          savedRoutes: state.savedRoutes.filter((r) => r.routeId !== option.routeId),
        };
      }
      return {
        savedRoutes: [option, ...state.savedRoutes].slice(0, 10),
      };
    }),
  setAuthUser: (authUser) => {
    set({ authUser, authLockPending: false });
    void setAuthSessionActive(authUser !== null);
  },
  unlockAuthSession: () => set({ authLockPending: false }),
  signOut: async () => {
    await signOutAuthSession();
    set({ authUser: null, authLockPending: false });
  },
  completeOnboarding: (choices) => {
    set((state) => ({
      hasCompletedOnboarding: true,
      hasHydratedPreferences: true,
      locationPermissionState: choices?.locationPermissionState ?? state.locationPermissionState,
      notificationsOptIn: choices?.notificationsOptIn ?? state.notificationsOptIn,
      cameraOptIn: choices?.cameraOptIn ?? state.cameraOptIn,
    }));
    void persistCurrentPreferences();
  },
  resetOnboarding: () => {
    set({ hasCompletedOnboarding: false });
    void persistCurrentPreferences();
  },
}));

async function persistCurrentPreferences(): Promise<void> {
  try {
    const s = useSessionStore.getState();
    await expoSecureStorageAdapter.setItem(
      PREFS_STORAGE_KEY,
      JSON.stringify({
        hasCompletedOnboarding: s.hasCompletedOnboarding,
        selectedCityCode: s.selectedCityCode,
        hasManualCitySelection: s.hasManualCitySelection,
        locale: s.locale,
        themeMode: s.themeMode,
        updateFrequencyTier: s.updateFrequencyTier,
        requireStepFree: s.requireStepFree,
        homeStation: s.homeStation,
        officeStation: s.officeStation,
      }),
    );
  } catch {
    // Preference storage failure must not block UI interactions.
  }
}
