import * as Location from 'expo-location';
import React, { useEffect, useMemo, useRef } from 'react';
import { ONBOARDING_CITY_CATALOG } from '../features/onboarding/city-catalog';
import { matchLiveJourneyProgress } from '../features/journey/route-helpers';
import {
  buildLiveJourneyNotificationContent,
  buildWeatherNotificationContent,
  dismissLiveJourneyNotification,
  dispatchLocalNotificationNow,
  fetchCityWeatherSnapshot,
  initializeNotificationRuntime,
  LIVE_JOURNEY_NOTIFICATION_ID,
  scheduleDelayedCommuterJoke,
} from '../services/notifications-service';
import { expoPermissionAdapter } from '../services/permissions-adapter';
import { stopVoiceGuidance } from '../services/voice-guidance';
import { useSessionStore } from '../state/session-store';
import { InterchangeArModal } from './InterchangeArModal';

/**
 * Watches the active metro journey regardless of which tab or screen the user is on.
 * Automatically opens the 2D Shortest-Path Map + continuous turn-by-turn Voice Guide
 * when approaching a platform interchange, and drives ongoing "Where is my train",
 * weather, and commuter-fun local notifications when opted in.
 */
export function GlobalInterchangeNavigator() {
  const activeJourneyOption = useSessionStore((s) => s.activeJourneyOption);
  const lastKnownCoords = useSessionStore((s) => s.lastKnownCoords);
  const setLastKnownCoords = useSessionStore((s) => s.setLastKnownCoords);
  const userConfirmedStationId = useSessionStore((s) => s.userConfirmedStationId);
  const selectedCityCode = useSessionStore((s) => s.selectedCityCode);
  const locale = useSessionStore((s) => s.locale);
  const notificationsOptIn = useSessionStore((s) => s.notificationsOptIn);
  const interchangeGuideTarget = useSessionStore((s) => s.interchangeGuideTarget);
  const voiceGuidanceEnabled = useSessionStore((s) => s.voiceGuidanceEnabled);
  const toggleVoiceGuidance = useSessionStore((s) => s.toggleVoiceGuidance);
  const openInterchangeGuide = useSessionStore((s) => s.openInterchangeGuide);
  const closeInterchangeGuide = useSessionStore((s) => s.closeInterchangeGuide);
  const promptedInterchangeKeys = useSessionStore((s) => s.promptedInterchangeKeys);
  const markInterchangePrompted = useSessionStore((s) => s.markInterchangePrompted);
  const lastNotifDispatchRef = useRef<{ stopKey: string; sentAt: number }>({
    stopKey: '',
    sentAt: 0,
  });
  const sentAmbientCityRef = useRef<string | null>(null);

  // Maintain foreground GPS updates whenever an active journey is running
  useEffect(() => {
    if (!activeJourneyOption) return;
    let active = true;
    let watchSub: Location.LocationSubscription | null = null;

    const startWatch = async () => {
      const status = await expoPermissionAdapter.getForegroundLocationStatus();
      if (!active || (status !== 'foreground_only' && status !== 'precise_granted')) return;

      try {
        watchSub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: 6_000,
            distanceInterval: 35,
          },
          (loc) => {
            if (!active) return;
            setLastKnownCoords({
              lat: loc.coords.latitude,
              lng: loc.coords.longitude,
              speedMps: loc.coords.speed ?? null,
              updatedAt: Date.now(),
            });
          },
        );
      } catch {
        // Ignore watch errors underground or in simulator
      }
    };

    void startWatch();
    return () => {
      active = false;
      watchSub?.remove();
    };
  }, [activeJourneyOption, setLastKnownCoords]);

  const liveMatch = useMemo(() => {
    if (!activeJourneyOption) return null;
    return matchLiveJourneyProgress({
      option: activeJourneyOption,
      userCoords: lastKnownCoords ? { lat: lastKnownCoords.lat, lng: lastKnownCoords.lng } : null,
      manualStationId: userConfirmedStationId,
    });
  }, [activeJourneyOption, lastKnownCoords, userConfirmedStationId]);

  useEffect(() => {
    if (!activeJourneyOption || !liveMatch) return;
    if (!liveMatch.isApproachingInterchange || !liveMatch.upcomingInterchange) return;

    const ic = liveMatch.upcomingInterchange;
    if (promptedInterchangeKeys.includes(ic.key)) return;

    markInterchangePrompted(ic.key);
    openInterchangeGuide({
      stationId: ic.stationId,
      stationName: ic.name,
      stationLocation: ic.location,
      fromLineId: ic.lineId,
      fromLineName: ic.lineName,
      fromLineColorHex: ic.lineColorHex,
      toLineId: ic.transferToLineId,
      toLineName: ic.transferToLineName,
      toLineColorHex: ic.transferToLineColorHex,
      towards: ic.transferToTowards,
      walkMinutes: ic.transferWalkMinutes,
      gates: ic.gates,
      stepFree: activeJourneyOption.stepFreeVerified,
    });
  }, [
    activeJourneyOption,
    liveMatch,
    promptedInterchangeKeys,
    markInterchangePrompted,
    openInterchangeGuide,
  ]);

  // Ongoing "Where is my train"-style live progress notification while journey is active
  useEffect(() => {
    if (!notificationsOptIn || !activeJourneyOption || !liveMatch) {
      lastNotifDispatchRef.current = { stopKey: '', sentAt: 0 };
      void dismissLiveJourneyNotification();
      return;
    }

    const stopKey = `${activeJourneyOption.routeId}:${liveMatch.currentStop?.stationId ?? 'none'}`;
    const now = Date.now();
    const shouldPush =
      lastNotifDispatchRef.current.stopKey !== stopKey ||
      now - lastNotifDispatchRef.current.sentAt >= 25_000;

    if (!shouldPush) return;
    lastNotifDispatchRef.current = { stopKey, sentAt: now };

    const payload = buildLiveJourneyNotificationContent({
      liveMatch,
      userCoords: lastKnownCoords ? { lat: lastKnownCoords.lat, lng: lastKnownCoords.lng } : null,
      speedMps: lastKnownCoords?.speedMps ?? null,
      locale,
    });
    void dispatchLocalNotificationNow(payload, LIVE_JOURNEY_NOTIFICATION_ID);
  }, [notificationsOptIn, activeJourneyOption, liveMatch, lastKnownCoords, locale]);

  // Occasional weather briefing & scheduled light commuter joke when notifications are enabled
  useEffect(() => {
    if (!notificationsOptIn) {
      sentAmbientCityRef.current = null;
      return;
    }
    if (sentAmbientCityRef.current === selectedCityCode) return;
    sentAmbientCityRef.current = selectedCityCode;

    let active = true;
    const runAmbientNotifications = async () => {
      await initializeNotificationRuntime();
      const city = ONBOARDING_CITY_CATALOG.find((c) => c.cityCode === selectedCityCode);
      const point = lastKnownCoords
        ? { lat: lastKnownCoords.lat, lng: lastKnownCoords.lng }
        : (city?.center ?? null);

      if (point && city) {
        const weather = await fetchCityWeatherSnapshot(point);
        if (!active) return;
        const alertPayload = buildWeatherNotificationContent({
          cityName: city.displayName,
          weather,
          locale,
        });
        if (alertPayload) {
          await dispatchLocalNotificationNow(alertPayload, `metroai-weather-${selectedCityCode}`);
        }
      }
      if (active) {
        await scheduleDelayedCommuterJoke(locale, 1800);
      }
    };

    const timer = setTimeout(() => {
      void runAmbientNotifications();
    }, 6000);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [notificationsOptIn, selectedCityCode, lastKnownCoords, locale]);

  return (
    <InterchangeArModal
      visible={interchangeGuideTarget !== null}
      target={interchangeGuideTarget}
      locale={locale}
      voiceEnabled={voiceGuidanceEnabled}
      onToggleVoice={() => {
        if (voiceGuidanceEnabled) stopVoiceGuidance();
        toggleVoiceGuidance();
      }}
      onClose={() => {
        stopVoiceGuidance();
        closeInterchangeGuide();
      }}
    />
  );
}
