import type { CityConfig, CityOperationalStatus, GeoPoint } from '@metroai/domain';
import type { CityTransitAdapter } from './city-adapter.js';
import { StaticCityTransitAdapter } from './static-city-adapter.js';

interface CatalogCitySeed {
  readonly cityCode: string;
  readonly displayName: string;
  readonly locales: readonly string[];
  readonly operatorId: string;
  readonly operationalStatus: CityOperationalStatus;
  readonly center: GeoPoint;
}

const INDIAN_METRO_SEEDS: readonly CatalogCitySeed[] = [
  {
    cityCode: 'delhi-ncr',
    displayName: 'Delhi NCR',
    locales: ['en', 'hi'],
    operatorId: 'dmrc',
    operationalStatus: 'operational',
    center: { lat: 28.6139, lng: 77.209 },
  },
  {
    cityCode: 'mumbai',
    displayName: 'Mumbai',
    locales: ['en', 'mr', 'hi'],
    operatorId: 'mmrda',
    operationalStatus: 'operational',
    center: { lat: 19.076, lng: 72.8777 },
  },
  {
    cityCode: 'bengaluru',
    displayName: 'Bengaluru',
    locales: ['en', 'kn', 'hi'],
    operatorId: 'bmrcl',
    operationalStatus: 'operational',
    center: { lat: 12.9716, lng: 77.5946 },
  },
  {
    cityCode: 'chennai',
    displayName: 'Chennai',
    locales: ['en', 'ta'],
    operatorId: 'cmrl',
    operationalStatus: 'operational',
    center: { lat: 13.0827, lng: 80.2707 },
  },
  {
    cityCode: 'kolkata',
    displayName: 'Kolkata',
    locales: ['en', 'bn', 'hi'],
    operatorId: 'kmrc',
    operationalStatus: 'operational',
    center: { lat: 22.5726, lng: 88.3639 },
  },
  {
    cityCode: 'hyderabad',
    displayName: 'Hyderabad',
    locales: ['en', 'te', 'hi'],
    operatorId: 'hmrl',
    operationalStatus: 'operational',
    center: { lat: 17.385, lng: 78.4867 },
  },
  {
    cityCode: 'pune',
    displayName: 'Pune',
    locales: ['en', 'mr', 'hi'],
    operatorId: 'maha-metro-pune',
    operationalStatus: 'operational',
    center: { lat: 18.5204, lng: 73.8567 },
  },
  {
    cityCode: 'ahmedabad',
    displayName: 'Ahmedabad',
    locales: ['en', 'gu', 'hi'],
    operatorId: 'gmrc',
    operationalStatus: 'operational',
    center: { lat: 23.0225, lng: 72.5714 },
  },
  {
    cityCode: 'kochi',
    displayName: 'Kochi',
    locales: ['en', 'ml'],
    operatorId: 'kmrl',
    operationalStatus: 'operational',
    center: { lat: 9.9312, lng: 76.2673 },
  },
  {
    cityCode: 'jaipur',
    displayName: 'Jaipur',
    locales: ['en', 'hi'],
    operatorId: 'jmrc',
    operationalStatus: 'operational',
    center: { lat: 26.9124, lng: 75.7873 },
  },
  {
    cityCode: 'lucknow',
    displayName: 'Lucknow',
    locales: ['en', 'hi'],
    operatorId: 'upmrc-lucknow',
    operationalStatus: 'operational',
    center: { lat: 26.8467, lng: 80.9462 },
  },
  {
    cityCode: 'kanpur',
    displayName: 'Kanpur',
    locales: ['en', 'hi'],
    operatorId: 'upmrc-kanpur',
    operationalStatus: 'operational',
    center: { lat: 26.4499, lng: 80.3319 },
  },
  {
    cityCode: 'agra',
    displayName: 'Agra',
    locales: ['en', 'hi'],
    operatorId: 'upmrc-agra',
    operationalStatus: 'operational',
    center: { lat: 27.1767, lng: 78.0081 },
  },
  {
    cityCode: 'noida',
    displayName: 'Noida',
    locales: ['en', 'hi'],
    operatorId: 'nmrc',
    operationalStatus: 'operational',
    center: { lat: 28.5355, lng: 77.391 },
  },
  {
    cityCode: 'nagpur',
    displayName: 'Nagpur',
    locales: ['en', 'mr', 'hi'],
    operatorId: 'maha-metro-nagpur',
    operationalStatus: 'operational',
    center: { lat: 21.1458, lng: 79.0882 },
  },
  {
    cityCode: 'navi-mumbai',
    displayName: 'Navi Mumbai',
    locales: ['en', 'mr', 'hi'],
    operatorId: 'cidco',
    operationalStatus: 'operational',
    center: { lat: 19.033, lng: 73.0297 },
  },
  {
    cityCode: 'bhopal',
    displayName: 'Bhopal',
    locales: ['en', 'hi'],
    operatorId: 'mpmrcl-bhopal',
    operationalStatus: 'operational',
    center: { lat: 23.2599, lng: 77.4126 },
  },
  {
    cityCode: 'indore',
    displayName: 'Indore',
    locales: ['en', 'hi'],
    operatorId: 'mpmrcl-indore',
    operationalStatus: 'operational',
    center: { lat: 22.7196, lng: 75.8577 },
  },
  {
    cityCode: 'patna',
    displayName: 'Patna',
    locales: ['en', 'hi'],
    operatorId: 'pmrc',
    operationalStatus: 'operational',
    center: { lat: 25.5941, lng: 85.1376 },
  },
  {
    cityCode: 'meerut',
    displayName: 'Meerut',
    locales: ['en', 'hi'],
    operatorId: 'ncrtc',
    operationalStatus: 'operational',
    center: { lat: 28.9845, lng: 77.7064 },
  },
  {
    cityCode: 'bhubaneswar',
    displayName: 'Bhubaneswar',
    locales: ['en', 'or', 'hi'],
    operatorId: 'odisha-metro',
    operationalStatus: 'under_construction',
    center: { lat: 20.2961, lng: 85.8245 },
  },
];

/**
 * Registers Indian metro city adapters with explicit operational status.
 * Non-operational networks stay filtered out of active selection until verified launch/ingestion.
 */
export function createIndianCityCatalogAdapters(): CityTransitAdapter[] {
  return INDIAN_METRO_SEEDS.map((seed) => {
    const config: CityConfig = {
      cityCode: seed.cityCode,
      displayName: seed.displayName,
      timezone: 'Asia/Kolkata',
      locales: seed.locales,
      operatorId: seed.operatorId,
      datasetVersion:
        seed.operationalStatus === 'operational'
          ? 'catalog-pending-ingestion'
          : 'under-construction',
      operationalStatus: seed.operationalStatus,
      center: seed.center,
      capabilities: {
        liveFeed: false,
        indoorRouting: false,
        ticketing: false,
        crowdIntelligence: false,
      },
    };

    return new StaticCityTransitAdapter({
      config,
      stations: [],
      segments: [],
      indoorNodes: [],
      indoorEdges: [],
    });
  });
}
