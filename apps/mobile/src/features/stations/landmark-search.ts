import type { StationSummaryDto } from '@metroai/contracts';
import type { GeoPoint } from '@metroai/domain';
import { z } from 'zod';
import { formatDistanceCompact, haversineDistanceMeters } from '../journey/route-helpers';

export interface LandmarkCatalogEntry {
  readonly id: string;
  readonly cityCode: string;
  readonly name: string;
  readonly aliases: readonly string[];
  readonly location: GeoPoint;
}

export interface NearestStationForLandmark {
  readonly station: StationSummaryDto;
  readonly distanceMeters: number;
  readonly distanceLabel: string;
  readonly walkMinutes: number;
  readonly autoMinutes: number;
}

export interface LandmarkResolution {
  readonly placeName: string;
  readonly source: 'curated_landmark' | 'osm_nominatim';
  readonly location: GeoPoint;
  readonly nearestStations: readonly NearestStationForLandmark[];
}

const CURATED_LANDMARKS: readonly LandmarkCatalogEntry[] = [
  // Delhi NCR
  {
    id: 'del:india-gate',
    cityCode: 'delhi-ncr',
    name: 'India Gate (Kartavya Path)',
    aliases: ['india gate', 'indiagate', 'india gat', 'kartavya path', 'war memorial'],
    location: { lat: 28.6129, lng: 77.2295 },
  },
  {
    id: 'del:red-fort',
    cityCode: 'delhi-ncr',
    name: 'Red Fort (Lal Qila)',
    aliases: ['red fort', 'lal qila', 'lal kila'],
    location: { lat: 28.6562, lng: 77.241 },
  },
  {
    id: 'del:connaught-place',
    cityCode: 'delhi-ncr',
    name: 'Connaught Place (CP)',
    aliases: ['connaught place', 'cp delhi', 'palika bazar'],
    location: { lat: 28.6315, lng: 77.2167 },
  },
  {
    id: 'del:qutub-minar',
    cityCode: 'delhi-ncr',
    name: 'Qutub Minar',
    aliases: ['qutub minar', 'qutab', 'mehrauli'],
    location: { lat: 28.5245, lng: 77.1855 },
  },
  {
    id: 'del:lotus-temple',
    cityCode: 'delhi-ncr',
    name: 'Lotus Temple',
    aliases: ['lotus temple', 'bahai temple'],
    location: { lat: 28.5535, lng: 77.2588 },
  },
  {
    id: 'del:akshardham',
    cityCode: 'delhi-ncr',
    name: 'Swaminarayan Akshardham Temple',
    aliases: ['akshardham', 'akshardham temple'],
    location: { lat: 28.6127, lng: 77.2773 },
  },
  {
    id: 'del:igi-airport',
    cityCode: 'delhi-ncr',
    name: 'Indira Gandhi International Airport (T3)',
    aliases: ['igi airport', 'delhi airport', 't3 airport', 'terminal 3', 'airport'],
    location: { lat: 28.5562, lng: 77.1 },
  },
  {
    id: 'del:ndls',
    cityCode: 'delhi-ncr',
    name: 'New Delhi Railway Station (NDLS)',
    aliases: ['new delhi railway', 'ndls', 'railway station'],
    location: { lat: 28.6419, lng: 77.2194 },
  },
  {
    id: 'del:aiims',
    cityCode: 'delhi-ncr',
    name: 'AIIMS Hospital Delhi',
    aliases: ['aiims', 'safdarjung hospital'],
    location: { lat: 28.5672, lng: 77.21 },
  },
  {
    id: 'del:sarojini',
    cityCode: 'delhi-ncr',
    name: 'Sarojini Nagar Market',
    aliases: ['sarojini', 'sarojini market', 'sn market'],
    location: { lat: 28.5744, lng: 77.1965 },
  },
  {
    id: 'del:cyberhub',
    cityCode: 'delhi-ncr',
    name: 'DLF CyberHub Gurugram',
    aliases: ['cyber hub', 'cyberhub', 'dlf cyber city', 'gurugram'],
    location: { lat: 28.495, lng: 77.0895 },
  },
  {
    id: 'del:humayun-tomb',
    cityCode: 'delhi-ncr',
    name: "Humayun's Tomb",
    aliases: ['humayun tomb', 'humayun', 'nizamuddin'],
    location: { lat: 28.5933, lng: 77.2507 },
  },
  // Bengaluru
  {
    id: 'blr:cubbon-park',
    cityCode: 'bengaluru',
    name: 'Cubbon Park / Vidhana Soudha',
    aliases: ['cubbon park', 'vidhana soudha'],
    location: { lat: 12.9763, lng: 77.5929 },
  },
  {
    id: 'blr:lalbagh',
    cityCode: 'bengaluru',
    name: 'Lalbagh Botanical Garden',
    aliases: ['lalbagh', 'botanical garden'],
    location: { lat: 12.9507, lng: 77.5848 },
  },
  {
    id: 'blr:koramangala',
    cityCode: 'bengaluru',
    name: 'Koramangala / Sony Signal',
    aliases: ['koramangala', 'forum mall'],
    location: { lat: 12.9352, lng: 77.6245 },
  },
  // Kochi
  {
    id: 'cok:lulu-mall',
    cityCode: 'kochi',
    name: 'LuLu Mall Kochi',
    aliases: ['lulu mall', 'lulu', 'edappally mall'],
    location: { lat: 10.0271, lng: 76.3082 },
  },
  {
    id: 'cok:marine-drive',
    cityCode: 'kochi',
    name: 'Marine Drive Kochi',
    aliases: ['marine drive', 'ernakulam waterfront'],
    location: { lat: 9.9816, lng: 76.2756 },
  },
  // Chennai
  {
    id: 'maa:marina-beach',
    cityCode: 'chennai',
    name: 'Marina Beach',
    aliases: ['marina beach', 'marina'],
    location: { lat: 13.05, lng: 80.2824 },
  },
  {
    id: 'maa:t-nagar',
    cityCode: 'chennai',
    name: 'T. Nagar Shopping District',
    aliases: ['t nagar', 'tnagar', 'pondicherry bazar', 'pondy bazaar'],
    location: { lat: 13.0418, lng: 80.2341 },
  },
  // Mumbai
  {
    id: 'bom:gateway',
    cityCode: 'mumbai',
    name: 'Gateway of India / Colaba',
    aliases: ['gateway of india', 'colaba', 'taj hotel'],
    location: { lat: 18.922, lng: 72.8347 },
  },
  {
    id: 'bom:bkc',
    cityCode: 'mumbai',
    name: 'Bandra Kurla Complex (BKC)',
    aliases: ['bkc', 'bandra kurla'],
    location: { lat: 19.0653, lng: 72.8681 },
  },
];

const OsmSearchItemSchema = z.object({
  display_name: z.string(),
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
});

export function rankNearestStationsForPoint(
  point: GeoPoint,
  stations: readonly StationSummaryDto[],
  options?: { readonly stepFreeOnly?: boolean; readonly limit?: number },
): NearestStationForLandmark[] {
  const limit = options?.limit ?? 3;
  const filtered = options?.stepFreeOnly ? stations.filter((s) => s.stepFreeAccess) : stations;

  return filtered
    .map((station) => {
      const distanceMeters = Math.round(haversineDistanceMeters(point, station.location));
      const km = distanceMeters / 1000;
      const walkMinutes = Math.max(2, Math.round(km * 12.5));
      const autoMinutes = Math.max(2, Math.round(km * 3.2 + 2));
      return {
        station,
        distanceMeters,
        distanceLabel: formatDistanceCompact(distanceMeters),
        walkMinutes,
        autoMinutes,
      };
    })
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, limit);
}

/**
 * Resolves offline/curated landmarks & hubs for queries where the user enters
 * a real-world place (e.g. "India Gate") instead of an exact metro station name.
 */
export function matchCuratedLandmarkForCity(
  query: string,
  cityCode: string,
  stations: readonly StationSummaryDto[],
  stepFreeOnly: boolean = false,
): LandmarkResolution | null {
  const normalized = query.trim().toLowerCase();
  if (normalized.length < 3 || stations.length === 0) return null;

  const hit = CURATED_LANDMARKS.find(
    (item) =>
      item.cityCode === cityCode &&
      (item.name.toLowerCase().includes(normalized) ||
        item.aliases.some((alias) => alias.includes(normalized) || normalized.includes(alias))),
  );
  if (!hit) return null;

  const nearestStations = rankNearestStationsForPoint(hit.location, stations, {
    stepFreeOnly,
    limit: 3,
  });
  if (nearestStations.length === 0) return null;

  return {
    placeName: hit.name,
    source: 'curated_landmark',
    location: hit.location,
    nearestStations,
  };
}

/**
 * Optional online OpenStreetMap Nominatim lookup when an arbitrary place name
 * matches neither a station nor our curated landmark directory.
 */
export async function searchOsmPlaceNearestStations(params: {
  readonly query: string;
  readonly cityCode: string;
  readonly cityDisplayName: string;
  readonly stations: readonly StationSummaryDto[];
  readonly stepFreeOnly?: boolean;
}): Promise<LandmarkResolution | null> {
  const q = params.query.trim();
  if (q.length < 3 || params.stations.length === 0) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const searchQuery = `${q}, ${params.cityDisplayName}, India`;
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=2&countrycodes=in&q=${encodeURIComponent(
      searchQuery,
    )}`;
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'MetroAI-Companion/0.1 (transit-lookup)',
        Accept: 'application/json',
      },
    });
    if (!response.ok) return null;
    const raw: unknown = await response.json();
    const parsed = z.array(OsmSearchItemSchema).safeParse(raw);
    if (!parsed.success || parsed.data.length === 0) return null;

    const top = parsed.data[0];
    if (!top) return null;

    const placeLocation = { lat: top.lat, lng: top.lon };
    const nearestStations = rankNearestStationsForPoint(placeLocation, params.stations, {
      ...(params.stepFreeOnly !== undefined ? { stepFreeOnly: params.stepFreeOnly } : {}),
      limit: 3,
    });
    if (nearestStations.length === 0) return null;

    // Ignore wildly far non-city results (> 45km outside metro stations)
    if ((nearestStations[0]?.distanceMeters ?? Number.POSITIVE_INFINITY) > 45_000) {
      return null;
    }

    const shortPlaceName = top.display_name.split(',')[0]?.trim() || q;
    return {
      placeName: shortPlaceName,
      source: 'osm_nominatim',
      location: placeLocation,
      nearestStations,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
