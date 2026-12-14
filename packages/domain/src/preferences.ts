export type SupportedLocale = 'en' | 'hi' | 'or' | 'bn' | 'mr' | 'ta' | 'te' | 'kn' | 'ml' | 'gu';

export interface LocaleOption {
  readonly code: SupportedLocale;
  readonly nativeLabel: string;
  readonly englishLabel: string;
  readonly bcp47: string;
}

export const SUPPORTED_LOCALE_OPTIONS: readonly LocaleOption[] = [
  { code: 'en', nativeLabel: 'English', englishLabel: 'English (Default)', bcp47: 'en-IN' },
  { code: 'hi', nativeLabel: 'हिन्दी', englishLabel: 'Hindi', bcp47: 'hi-IN' },
  { code: 'or', nativeLabel: 'ଓଡ଼ିଆ', englishLabel: 'Odia', bcp47: 'or-IN' },
  { code: 'bn', nativeLabel: 'বাংলা', englishLabel: 'Bengali', bcp47: 'bn-IN' },
  { code: 'mr', nativeLabel: 'मराठी', englishLabel: 'Marathi', bcp47: 'mr-IN' },
  { code: 'ta', nativeLabel: 'தமிழ்', englishLabel: 'Tamil', bcp47: 'ta-IN' },
  { code: 'te', nativeLabel: 'తెలుగు', englishLabel: 'Telugu', bcp47: 'te-IN' },
  { code: 'kn', nativeLabel: 'ಕನ್ನಡ', englishLabel: 'Kannada', bcp47: 'kn-IN' },
  { code: 'ml', nativeLabel: 'മലയാളം', englishLabel: 'Malayalam', bcp47: 'ml-IN' },
  { code: 'gu', nativeLabel: 'ગુજરાતી', englishLabel: 'Gujarati', bcp47: 'gu-IN' },
];

const SUPPORTED_LOCALE_CODES = new Set<string>(SUPPORTED_LOCALE_OPTIONS.map((item) => item.code));

export type UpdateFrequencyTier = 'battery_saver' | 'balanced' | 'live_active';

export type AppLifecycleState = 'active' | 'background' | 'inactive' | 'unknown';

const TIER_INTERVAL_MS: Record<UpdateFrequencyTier, number> = {
  battery_saver: 60_000,
  balanced: 30_000,
  live_active: 15_000,
};

/**
 * Normalizes a BCP-47 tag to a supported MetroAI UI locale, defaulting to English (`en`).
 */
export function normalizeLocale(input: string | null | undefined): SupportedLocale {
  if (!input) return 'en';
  const base = input.trim().toLowerCase().split(/[-_]/)[0];
  if (base && SUPPORTED_LOCALE_CODES.has(base)) {
    return base as SupportedLocale;
  }
  return 'en';
}

/**
 * Returns a bounded polling interval in milliseconds (or `false` to pause) based on
 * the passenger's selected update tier, OS app lifecycle state, and network connectivity.
 * Never polls at high frequency (< 15s) or while backgrounded/offline.
 */
export function resolveAdaptivePollingIntervalMs(params: {
  readonly tier: UpdateFrequencyTier;
  readonly appState: AppLifecycleState;
  readonly isOffline?: boolean;
}): number | false {
  if (params.isOffline) {
    return false;
  }

  if (params.appState !== 'active') {
    return false;
  }

  return TIER_INTERVAL_MS[params.tier];
}
