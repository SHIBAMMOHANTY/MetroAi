import type { AirQualityDataDto } from '@metroai/contracts';
import type { GeoPoint, SupportedLocale } from '@metroai/domain';
import { z } from 'zod';
import {
  formatDistanceCompact,
  formatSpeedKmh,
  haversineDistanceMeters,
  type LiveJourneyMatchState,
} from '../features/journey/route-helpers';

export const LIVE_JOURNEY_NOTIFICATION_ID = 'metroai-live-journey';

interface NotificationPermissionResponse {
  status?: string;
}

interface NotificationsModuleLike {
  setNotificationHandler(handler: {
    handleNotification: () => Promise<{
      shouldShowAlert: boolean;
      shouldPlaySound: boolean;
      shouldSetBadge: boolean;
      shouldShowBanner?: boolean;
      shouldShowList?: boolean;
    }>;
  }): void;
  getPermissionsAsync(): Promise<NotificationPermissionResponse>;
  requestPermissionsAsync(): Promise<NotificationPermissionResponse>;
  setNotificationChannelAsync?(
    channelId: string,
    channel: {
      name: string;
      importance: number;
      lightColor?: string;
      sound?: string | null;
      enableVibrate?: boolean;
      showBadge?: boolean;
    },
  ): Promise<unknown>;
  scheduleNotificationAsync(request: {
    identifier?: string;
    content: {
      title: string;
      body: string;
      data?: Record<string, unknown>;
      color?: string;
      sticky?: boolean;
      sound?: string | boolean | null;
      channelId?: string;
    };
    trigger: null | {
      seconds: number;
      repeats?: boolean;
      channelId?: string;
    };
  }): Promise<string>;
  dismissNotificationAsync?(identifier: string): Promise<void>;
}

const OpenMeteoWeatherSchema = z.object({
  current: z.object({
    temperature_2m: z.number().nullable().optional(),
    weather_code: z.number().int().nullable().optional(),
  }),
});

export interface WeatherSnapshot {
  readonly temperatureC: number;
  readonly condition: 'clear' | 'cloudy' | 'rain' | 'storm' | 'fog';
  readonly observedAt: string;
}

export interface NotificationPayload {
  readonly title: string;
  readonly body: string;
  readonly channelId: 'live-journey' | 'weather-alerts' | 'commuter-fun';
  readonly sticky?: boolean;
  readonly data?: Readonly<Record<string, unknown>>;
}

let handlerInitialized = false;

function getNotificationsModule(): NotificationsModuleLike | null {
  try {
    // Dynamic require preserves Node/Vitest compatibility when native expo-notifications is unavailable.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-notifications') as Partial<NotificationsModuleLike>;
    if (
      typeof mod.scheduleNotificationAsync === 'function' &&
      typeof mod.getPermissionsAsync === 'function'
    ) {
      return mod as NotificationsModuleLike;
    }
    return null;
  } catch {
    return null;
  }
}

export async function initializeNotificationRuntime(): Promise<void> {
  const mod = getNotificationsModule();
  if (!mod || handlerInitialized) return;
  handlerInitialized = true;

  try {
    mod.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });

    if (typeof mod.setNotificationChannelAsync === 'function') {
      await Promise.allSettled([
        mod.setNotificationChannelAsync('live-journey', {
          name: 'Live Metro Tracker',
          importance: 3, // DEFAULT (silent ongoing status like Where Is My Train)
          lightColor: '#0A47C2',
          sound: null,
          enableVibrate: false,
          showBadge: false,
        }),
        mod.setNotificationChannelAsync('weather-alerts', {
          name: 'Weather & AQI Alerts',
          importance: 3,
          lightColor: '#0284C7',
          sound: 'default',
          showBadge: false,
        }),
        mod.setNotificationChannelAsync('commuter-fun', {
          name: 'Commuter Tips & Metro Jokes',
          importance: 2, // LOW
          lightColor: '#2563EB',
          sound: null,
          showBadge: false,
        }),
      ]);
    }
  } catch {
    // Ignore unsupported platform runtime errors
  }
}

export async function requestOsNotificationPermission(): Promise<boolean> {
  const mod = getNotificationsModule();
  if (!mod) return false;
  try {
    const existing = await mod.getPermissionsAsync();
    if (existing.status === 'granted') return true;
    const requested = await mod.requestPermissionsAsync();
    return requested.status === 'granted';
  } catch {
    return false;
  }
}

export async function hasOsNotificationPermission(): Promise<boolean> {
  const mod = getNotificationsModule();
  if (!mod) return false;
  try {
    const existing = await mod.getPermissionsAsync();
    return existing.status === 'granted';
  } catch {
    return false;
  }
}

function classifyWmoWeatherCode(code: number | null | undefined): WeatherSnapshot['condition'] {
  if (code === null || code === undefined) return 'clear';
  if (code >= 95) return 'storm';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 1 && code <= 3) return 'cloudy';
  return 'clear';
}

export async function fetchCityWeatherSnapshot(point: GeoPoint): Promise<WeatherSnapshot | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
      String(point.lat),
    )}&longitude=${encodeURIComponent(String(point.lng))}&current=temperature_2m,weather_code`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const raw: unknown = await res.json();
    const parsed = OpenMeteoWeatherSchema.safeParse(raw);
    if (!parsed.success) return null;

    const temp = parsed.data.current.temperature_2m;
    if (temp === null || temp === undefined || !Number.isFinite(temp)) return null;

    return {
      temperatureC: Math.round(temp),
      condition: classifyWmoWeatherCode(parsed.data.current.weather_code),
      observedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Builds an ongoing "Where is my train"-style live progress notification showing
 * remaining distance to destination, current GPS speed (honestly marked underground),
 * current/next station, and ETA.
 */
export function buildLiveJourneyNotificationContent(params: {
  readonly liveMatch: LiveJourneyMatchState;
  readonly userCoords: GeoPoint | null;
  readonly speedMps: number | null;
  readonly locale: SupportedLocale;
}): NotificationPayload {
  const { liveMatch, userCoords, speedMps, locale } = params;
  const stops = liveMatch.timelineStops;
  const destination = stops[stops.length - 1];
  const destName = destination?.name ?? (locale === 'hi' ? 'गंतव्य' : 'Destination');

  let distLabel = '';
  if (
    userCoords &&
    destination &&
    (destination.location.lat !== 0 || destination.location.lng !== 0)
  ) {
    const meters = haversineDistanceMeters(userCoords, destination.location);
    distLabel = formatDistanceCompact(meters);
  } else {
    distLabel = `${liveMatch.remainingStopsCount} stops left`;
  }

  const speed = formatSpeedKmh(speedMps);
  const speedText = speed.isReliable
    ? speed.label
    : locale === 'hi'
      ? 'स्पीड GPS अनुपलब्ध'
      : 'Speed GPS N/A';

  if (locale === 'hi') {
    const currentLabel = liveMatch.currentStop?.name ?? 'स्टेशन सिंक जारी';
    const nextLabel = liveMatch.nextStop?.name ?? destName;
    return {
      title: `🚇 ${destName} · ${distLabel} दूर (~${Math.round(liveMatch.remainingMinutesEstimate)} मिनट)`,
      body: `अभी: ${currentLabel} → अगला: ${nextLabel} · ${speedText} · पहुंचेगा ${liveMatch.destinationEtaClock}`,
      channelId: 'live-journey',
      sticky: true,
      data: { kind: 'live_journey', stopId: liveMatch.currentStop?.stationId ?? null },
    };
  }

  const currentLabel = liveMatch.currentStop?.name ?? 'Awaiting stop sync';
  const nextLabel = liveMatch.nextStop?.name ?? destName;
  return {
    title: `🚇 To ${destName} · ${distLabel} left (~${Math.round(liveMatch.remainingMinutesEstimate)} min)`,
    body: `At ${currentLabel} → Next: ${nextLabel} · ${speedText} · ETA ${liveMatch.destinationEtaClock}`,
    channelId: 'live-journey',
    sticky: true,
    data: { kind: 'live_journey', stopId: liveMatch.currentStop?.stationId ?? null },
  };
}

/**
 * Generates contextual weather / air-quality transit alerts from real Open-Meteo readings.
 */
export function buildWeatherNotificationContent(params: {
  readonly cityName: string;
  readonly weather: WeatherSnapshot | null;
  readonly aqiData?: AirQualityDataDto | null;
  readonly locale: SupportedLocale;
}): NotificationPayload | null {
  const { cityName, weather, aqiData, locale } = params;
  const aqiVal = aqiData?.aqi ?? null;

  if (weather) {
    const temp = weather.temperatureC;
    if (weather.condition === 'rain' || weather.condition === 'storm') {
      return {
        title:
          locale === 'hi'
            ? `🌧️ ${cityName} मौसम अपडेट (${temp}°C)`
            : `🌧️ Rain in ${cityName} (${temp}°C)`,
        body:
          locale === 'hi'
            ? 'बाहर बारिश है — मेट्रो से आरामदायक सफ़र करें, स्टेशनों पर छाता और हल्की भीड़ संभावित है।'
            : 'Rain outside — take MetroAI’s covered routes; allow ~5 extra mins at busy concourses.',
        channelId: 'weather-alerts',
        data: { kind: 'weather', condition: weather.condition },
      };
    }

    if (temp >= 36) {
      return {
        title:
          locale === 'hi'
            ? `☀️ ${cityName} गर्मी अलर्ट (${temp}°C)`
            : `☀️ Heat Alert in ${cityName} (${temp}°C)`,
        body:
          locale === 'hi'
            ? `तेज़ धूप और ${temp}°C तापमान — ठंडे AC मेट्रो कोच चुनें और पानी साथ रखें।`
            : `High ${temp}°C outside — beat the heat inside cooled Metro coaches and check less-crowded cars.`,
        channelId: 'weather-alerts',
        data: { kind: 'weather', condition: weather.condition },
      };
    }

    if (weather.condition === 'fog') {
      return {
        title:
          locale === 'hi'
            ? `🌫️ ${cityName} कोहरा अलर्ट (${temp}°C)`
            : `🌫️ Fog Advisory in ${cityName} (${temp}°C)`,
        body:
          locale === 'hi'
            ? 'बाहर विज़िबिलिटी कम है — सड़क ट्रैफ़िक के मुकाबले मेट्रो समय की बचत करेगी।'
            : 'Low road visibility — underground & elevated Metro lines keep steady schedules.',
        channelId: 'weather-alerts',
        data: { kind: 'weather', condition: weather.condition },
      };
    }

    if (aqiVal !== null && aqiVal >= 151) {
      return {
        title:
          locale === 'hi'
            ? `😷 ${cityName} वायु गुणवत्ता: AQI ${aqiVal}`
            : `😷 ${cityName} Air Quality: AQI ${aqiVal} (${temp}°C)`,
        body:
          locale === 'hi'
            ? 'खराब हवा की वजह से एलीवेटेड स्टेशनों पर मास्क पहनें और AC कोच का उपयोग करें।'
            : 'Elevated PM levels today — keep a mask handy on open platforms & prefer AC coaches.',
        channelId: 'weather-alerts',
        data: { kind: 'aqi_weather', aqi: aqiVal },
      };
    }

    return {
      title:
        locale === 'hi' ? `🌤️ ${cityName} मौसम: ${temp}°C` : `🌤️ ${cityName} Weather: ${temp}°C`,
      body:
        locale === 'hi'
          ? `सफ़र के लिए सुहावना मौसम${aqiVal !== null ? ` · AQI ${aqiVal}` : ''}। शुभ यात्रा!`
          : `Smooth transit weather${aqiVal !== null ? ` · US AQI ${aqiVal}` : ''}. Have a great Metro ride!`,
      channelId: 'weather-alerts',
      data: { kind: 'weather', condition: weather.condition },
    };
  }

  if (aqiVal !== null) {
    return {
      title:
        locale === 'hi'
          ? `🍃 ${cityName} AQI अपडेट: ${aqiVal}`
          : `🍃 ${cityName} AQI Update: ${aqiVal}`,
      body:
        aqiData?.advisory ??
        (locale === 'hi'
          ? 'स्टेशन के बाहर ताज़ा वायु गुणवत्ता रीडिंग देखें।'
          : 'Live air-quality telemetry ready on your MetroAI Home dashboard.'),
      channelId: 'weather-alerts',
      data: { kind: 'aqi', aqi: aqiVal },
    };
  }

  return null;
}

const METRO_JOKES_EN: readonly { readonly title: string; readonly body: string }[] = [
  {
    title: '🚇 Metro Humor Express',
    body: 'Why does the interchange station never get lonely? Because every line drops by to connect!',
  },
  {
    title: '🪑 Seat Hunt Level: Pro',
    body: 'Fastest reflex in town? Spotting someone reach for their backpack one stop before terminal station.',
  },
  {
    title: '❄️ Summer Cheat Code',
    body: 'Stepping from 42°C street heat into a chilled Metro coach feels like unlocking VIP mode for ₹30.',
  },
  {
    title: '⏱️ Commuter Math',
    body: 'Road GPS: "45 mins with heavy jam." MetroAI: "16 mins flat. Bonus: read 2 chapters."',
  },
  {
    title: '🚪 Door Philosophy',
    body: '"Doors will open on the left" — the only plot twist we actually appreciate before stepping out.',
  },
];

const METRO_JOKES_HI: readonly { readonly title: string; readonly body: string }[] = [
  {
    title: '🚇 मेट्रो मस्ती एक्सप्रेस',
    body: 'मेट्रो की दो ही सच्चाइयाँ हैं — "अगला स्टेशन दाहिनी ओर" और खाली सीट देखते ही ओलंपिक स्पीड!',
  },
  {
    title: '🪑 सीट लॉजिक 101',
    body: 'ट्रेन में सबसे बड़ा सस्पेंस तब होता है जब सामने खड़ा यात्री अपना बैग उठा ले — उतरेगा या सिर्फ खड़ा हुआ है?',
  },
  {
    title: '❄️ गर्मी का असली जुगाड़',
    body: '42°C की धूप से ठंडे मेट्रो कोच में कदम रखना ऐसा लगता है जैसे ज़िंदगी ने नया लेवल अनलॉक कर दिया हो!',
  },
  {
    title: '⏱️ ट्रैफ़िक से आज़ादी',
    body: 'सड़क पर मैप्स बोले "52 मिनट लाल जाम", मेट्रो बोली "18 मिनट में कॉफी के साथ पहुंचो!"',
  },
  {
    title: '🚪 दरवाज़ा सस्पेंस',
    body: '"दरवाज़े बाईं ओर खुलेंगे" — एकमात्र अनाउंसमेंट जिस पर हर मुसाफ़िर आंख बंद करके भरोसा करता है!',
  },
];

export function pickRandomCommuterJoke(
  locale: SupportedLocale,
  randomSeed: number = Math.random(),
): NotificationPayload {
  const pool = locale === 'hi' ? METRO_JOKES_HI : METRO_JOKES_EN;
  const safeSeed = Number.isFinite(randomSeed) ? Math.abs(randomSeed) : 0;
  const idx = Math.floor(safeSeed * pool.length) % pool.length;
  const picked = pool[idx] ?? pool[0];
  return {
    title: picked?.title ?? '🚇 MetroAI Break',
    body: picked?.body ?? 'Smooth rides ahead with MetroAI!',
    channelId: 'commuter-fun',
    data: { kind: 'fun_joke', index: idx },
  };
}

export async function dispatchLocalNotificationNow(
  payload: NotificationPayload,
  identifier?: string,
): Promise<boolean> {
  const mod = getNotificationsModule();
  if (!mod) return false;

  try {
    await initializeNotificationRuntime();
    const perm = await mod.getPermissionsAsync();
    if (perm.status !== 'granted') return false;

    await mod.scheduleNotificationAsync({
      ...(identifier ? { identifier } : {}),
      content: {
        title: payload.title,
        body: payload.body,
        color: '#0A47C2',
        sticky: Boolean(payload.sticky),
        channelId: payload.channelId,
        sound: payload.sticky ? null : 'default',
        ...(payload.data ? { data: { ...payload.data } } : {}),
      },
      trigger: null,
    });
    return true;
  } catch {
    return false;
  }
}

export async function scheduleDelayedCommuterJoke(
  locale: SupportedLocale,
  delaySeconds: number = 1800,
): Promise<boolean> {
  const mod = getNotificationsModule();
  if (!mod) return false;
  try {
    await initializeNotificationRuntime();
    const perm = await mod.getPermissionsAsync();
    if (perm.status !== 'granted') return false;

    const joke = pickRandomCommuterJoke(locale);
    await mod.scheduleNotificationAsync({
      identifier: 'metroai-random-fun-joke',
      content: {
        title: joke.title,
        body: joke.body,
        color: '#0A47C2',
        channelId: 'commuter-fun',
        ...(joke.data ? { data: { ...joke.data } } : {}),
      },
      trigger: {
        seconds: Math.max(60, delaySeconds),
        channelId: 'commuter-fun',
      },
    });
    return true;
  } catch {
    return false;
  }
}

export async function dismissLiveJourneyNotification(): Promise<void> {
  const mod = getNotificationsModule();
  if (!mod || typeof mod.dismissNotificationAsync !== 'function') return;
  try {
    await mod.dismissNotificationAsync(LIVE_JOURNEY_NOTIFICATION_ID);
  } catch {
    // Ignore dismissal errors
  }
}
