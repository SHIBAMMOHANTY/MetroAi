import type { Ionicons } from '@expo/vector-icons';
import type { CitySummaryDto } from '@metroai/contracts';
import {
  normalizeLocale,
  type CityOperationalStatus,
  type GeoPoint,
  type SupportedLocale,
} from '@metroai/domain';

export interface CityTileSpec {
  readonly cityCode: string;
  readonly displayName: string;
  readonly localLanguage: SupportedLocale;
  readonly operationalStatus: CityOperationalStatus;
  readonly center: GeoPoint;
  readonly icon: keyof typeof Ionicons.glyphMap;
  readonly tileTint: string;
  readonly accentColor: string;
}

const DYNAMIC_PALETTES: readonly { readonly tileTint: string; readonly accentColor: string }[] = [
  { tileTint: '#E8F2FF', accentColor: '#2563EB' },
  { tileTint: '#E9F8EF', accentColor: '#16A34A' },
  { tileTint: '#FFF1E6', accentColor: '#D97706' },
  { tileTint: '#F3E8FF', accentColor: '#7C3AED' },
  { tileTint: '#E0F2FE', accentColor: '#0284C7' },
  { tileTint: '#FCE7F3', accentColor: '#DB2777' },
];

export const ONBOARDING_CITY_CATALOG: readonly CityTileSpec[] = [
  {
    cityCode: 'delhi-ncr',
    displayName: 'Delhi NCR',
    localLanguage: 'hi',
    operationalStatus: 'operational',
    center: { lat: 28.6139, lng: 77.209 },
    icon: 'business-outline',
    tileTint: '#FFF1E6',
    accentColor: '#D97706',
  },
  {
    cityCode: 'mumbai',
    displayName: 'Mumbai',
    localLanguage: 'mr',
    operationalStatus: 'operational',
    center: { lat: 19.076, lng: 72.8777 },
    icon: 'boat-outline',
    tileTint: '#E8F2FF',
    accentColor: '#2563EB',
  },
  {
    cityCode: 'bengaluru',
    displayName: 'Bengaluru',
    localLanguage: 'kn',
    operationalStatus: 'operational',
    center: { lat: 12.9716, lng: 77.5946 },
    icon: 'leaf-outline',
    tileTint: '#E9F8EF',
    accentColor: '#16A34A',
  },
  {
    cityCode: 'chennai',
    displayName: 'Chennai',
    localLanguage: 'ta',
    operationalStatus: 'operational',
    center: { lat: 13.0827, lng: 80.2707 },
    icon: 'sunny-outline',
    tileTint: '#FFF4E5',
    accentColor: '#EA580C',
  },
  {
    cityCode: 'kolkata',
    displayName: 'Kolkata',
    localLanguage: 'bn',
    operationalStatus: 'operational',
    center: { lat: 22.5726, lng: 88.3639 },
    icon: 'git-network-outline',
    tileTint: '#F3E8FF',
    accentColor: '#7C3AED',
  },
  {
    cityCode: 'hyderabad',
    displayName: 'Hyderabad',
    localLanguage: 'te',
    operationalStatus: 'operational',
    center: { lat: 17.385, lng: 78.4867 },
    icon: 'sparkles-outline',
    tileTint: '#FCE7F3',
    accentColor: '#DB2777',
  },
  {
    cityCode: 'pune',
    displayName: 'Pune',
    localLanguage: 'mr',
    operationalStatus: 'operational',
    center: { lat: 18.5204, lng: 73.8567 },
    icon: 'shield-outline',
    tileTint: '#FEF3C7',
    accentColor: '#CA8A04',
  },
  {
    cityCode: 'ahmedabad',
    displayName: 'Ahmedabad',
    localLanguage: 'gu',
    operationalStatus: 'operational',
    center: { lat: 23.0225, lng: 72.5714 },
    icon: 'grid-outline',
    tileTint: '#E0F2FE',
    accentColor: '#0284C7',
  },
  {
    cityCode: 'kochi',
    displayName: 'Kochi',
    localLanguage: 'ml',
    operationalStatus: 'operational',
    center: { lat: 9.9312, lng: 76.2673 },
    icon: 'water-outline',
    tileTint: '#DCFCE7',
    accentColor: '#0D9488',
  },
  {
    cityCode: 'jaipur',
    displayName: 'Jaipur',
    localLanguage: 'hi',
    operationalStatus: 'operational',
    center: { lat: 26.9124, lng: 75.7873 },
    icon: 'prism-outline',
    tileTint: '#FFE4E6',
    accentColor: '#E11D48',
  },
  {
    cityCode: 'lucknow',
    displayName: 'Lucknow',
    localLanguage: 'hi',
    operationalStatus: 'operational',
    center: { lat: 26.8467, lng: 80.9462 },
    icon: 'star-outline',
    tileTint: '#F3E8FF',
    accentColor: '#9333EA',
  },
  {
    cityCode: 'kanpur',
    displayName: 'Kanpur',
    localLanguage: 'hi',
    operationalStatus: 'operational',
    center: { lat: 26.4499, lng: 80.3319 },
    icon: 'train-outline',
    tileTint: '#FEE2E2',
    accentColor: '#DC2626',
  },
  {
    cityCode: 'agra',
    displayName: 'Agra',
    localLanguage: 'hi',
    operationalStatus: 'operational',
    center: { lat: 27.1767, lng: 78.0081 },
    icon: 'diamond-outline',
    tileTint: '#E0F2FE',
    accentColor: '#0369A1',
  },
  {
    cityCode: 'noida',
    displayName: 'Noida',
    localLanguage: 'hi',
    operationalStatus: 'operational',
    center: { lat: 28.5355, lng: 77.391 },
    icon: 'layers-outline',
    tileTint: '#E6F4FE',
    accentColor: '#0891B2',
  },
  {
    cityCode: 'nagpur',
    displayName: 'Nagpur',
    localLanguage: 'mr',
    operationalStatus: 'operational',
    center: { lat: 21.1458, lng: 79.0882 },
    icon: 'ellipse-outline',
    tileTint: '#FEF9C3',
    accentColor: '#D97706',
  },
  {
    cityCode: 'navi-mumbai',
    displayName: 'Navi Mumbai',
    localLanguage: 'mr',
    operationalStatus: 'operational',
    center: { lat: 19.033, lng: 73.0297 },
    icon: 'trail-sign-outline',
    tileTint: '#FCE7F3',
    accentColor: '#BE185D',
  },
  {
    cityCode: 'bhopal',
    displayName: 'Bhopal',
    localLanguage: 'hi',
    operationalStatus: 'operational',
    center: { lat: 23.2599, lng: 77.4126 },
    icon: 'compass-outline',
    tileTint: '#FFEDD5',
    accentColor: '#C2410C',
  },
  {
    cityCode: 'indore',
    displayName: 'Indore',
    localLanguage: 'hi',
    operationalStatus: 'operational',
    center: { lat: 22.7196, lng: 75.8577 },
    icon: 'ribbon-outline',
    tileTint: '#E0E7FF',
    accentColor: '#4338CA',
  },
  {
    cityCode: 'patna',
    displayName: 'Patna',
    localLanguage: 'hi',
    operationalStatus: 'operational',
    center: { lat: 25.5941, lng: 85.1376 },
    icon: 'globe-outline',
    tileTint: '#DCFCE7',
    accentColor: '#15803D',
  },
  {
    cityCode: 'meerut',
    displayName: 'Meerut',
    localLanguage: 'hi',
    operationalStatus: 'operational',
    center: { lat: 28.9845, lng: 77.7064 },
    icon: 'time-outline',
    tileTint: '#FFE4E6',
    accentColor: '#BE123C',
  },
];

function resolveLocalLanguage(locales: readonly string[]): SupportedLocale {
  const nonEnglish = locales.find((code) => code !== 'en');
  return normalizeLocale(nonEnglish ?? locales[0]);
}

/**
 * Merges live operational cities returned by `/v1/cities` with known local visual specs
 * so newly launched metro networks automatically appear without requiring a mobile update.
 */
export function mergeApiCitiesWithFallback(
  apiCities: readonly CitySummaryDto[],
  fallbackCatalog: readonly CityTileSpec[] = ONBOARDING_CITY_CATALOG,
): CityTileSpec[] {
  const knownMap = new Map(fallbackCatalog.map((c) => [c.cityCode, c]));

  return apiCities
    .filter((city) => city.operationalStatus === 'operational')
    .map((city, index) => {
      const known = knownMap.get(city.cityCode);
      if (known) {
        return {
          ...known,
          displayName: city.displayName,
          operationalStatus: city.operationalStatus,
          center: city.center ?? known.center,
        };
      }
      const palette = DYNAMIC_PALETTES[index % DYNAMIC_PALETTES.length] ?? {
        tileTint: '#E8F2FF',
        accentColor: '#2563EB',
      };
      return {
        cityCode: city.cityCode,
        displayName: city.displayName,
        localLanguage: resolveLocalLanguage(city.locales),
        operationalStatus: city.operationalStatus,
        center: city.center ?? { lat: 0, lng: 0 },
        icon: 'subway-outline',
        tileTint: palette.tileTint,
        accentColor: palette.accentColor,
      };
    });
}

export function filterCitiesByQuery(
  cities: readonly CityTileSpec[],
  query: string,
): CityTileSpec[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [...cities];
  return cities.filter(
    (city) =>
      city.displayName.toLowerCase().includes(normalized) ||
      city.cityCode.toLowerCase().includes(normalized),
  );
}
