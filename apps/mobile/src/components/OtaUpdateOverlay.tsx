import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import {
  createExpoUpdatesAdapter,
  runOtaCheckAndUpdateFlow,
  type OtaUpdatePhase,
} from '../services/ota-updates';
import { useSessionStore } from '../state/session-store';
import { radii, spacing } from '../theme/tokens';

const MIN_CHECK_INTERVAL_MS = 10 * 60 * 1000;

function OtaMetroEmblem() {
  return (
    <Svg width={56} height={56} viewBox="0 0 100 100" fill="none">
      <Path
        d="M16 80V22C16 19.8 17.8 18 20 18H29.5C31.1 18 32.6 18.7 33.6 20L50 40.5L66.4 20C67.4 18.7 68.9 18 70.5 18H80C82.2 18 84 19.8 84 22V80C84 82.2 82.2 84 80 84H72C69.8 84 68 82.2 68 80V44.5L53.8 61.5C51.8 63.8 48.2 63.8 46.2 61.5L32 44.5V80C32 82.2 30.2 84 28 84H20C17.8 84 16 82.2 16 80Z"
        fill="#FFFFFF"
      />
      <Rect x="39" y="57" width="22" height="21" rx="7" fill="#FFFFFF" />
      <Rect x="43" y="61" width="14" height="6.5" rx="2.5" fill="#0A47C2" />
      <Circle cx="44.5" cy="72" r="2" fill="#0A47C2" />
      <Circle cx="55.5" cy="72" r="2" fill="#0A47C2" />
    </Svg>
  );
}

/**
 * Automatically checks Expo OTA updates on app launch and foreground resume.
 * When an update exists, renders a smooth animated Metro train progress screen
 * while downloading and restarts automatically via Updates.reloadAsync().
 */
export function OtaUpdateOverlay() {
  const locale = useSessionStore((s) => s.locale);
  const reducedMotion = useReducedMotion();
  const [phase, setPhase] = useState<OtaUpdatePhase>('idle');
  const lastCheckAtRef = useRef(0);

  const trainTravel = useSharedValue(0);
  const pulseScale = useSharedValue(1);

  const isVisible = phase === 'downloading' || phase === 'restarting';

  useEffect(() => {
    const checkNow = () => {
      const now = Date.now();
      if (now - lastCheckAtRef.current < MIN_CHECK_INTERVAL_MS) return;
      lastCheckAtRef.current = now;

      const isDevMode = typeof __DEV__ !== 'undefined' && __DEV__;
      void runOtaCheckAndUpdateFlow(createExpoUpdatesAdapter(), {
        isDev: isDevMode,
        restartDelayMs: 650,
        onPhaseChange: setPhase,
      });
    };

    checkNow();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        checkNow();
      }
    });
    return () => {
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (!isVisible || reducedMotion) {
      trainTravel.value = phase === 'restarting' ? 1 : 0.45;
      pulseScale.value = 1;
      return;
    }

    trainTravel.value = 0;
    trainTravel.value = withRepeat(
      withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.ease) }),
      -1,
      false,
    );
    pulseScale.value = withRepeat(
      withTiming(1.12, { duration: 900, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [isVisible, phase, reducedMotion, trainTravel, pulseScale]);

  const movingTrainStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: trainTravel.value * 184 }],
  }));

  const emblemStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
  }));

  if (!isVisible) return null;

  const isHindi = locale === 'hi';
  const headline =
    phase === 'restarting'
      ? isHindi
        ? 'अपडेट लागू हो रहा है...'
        : 'Applying Update & Restarting...'
      : isHindi
        ? 'नया MetroAI अपडेट डाउनलोड हो रहा है...'
        : 'Downloading MetroAI Update...';

  const subtitle =
    phase === 'restarting'
      ? isHindi
        ? 'नया वर्ज़न तैयार है। ऐप अभी रीस्टार्ट हो रहा है।'
        : 'Update verified. Reloading your metro companion now.'
      : isHindi
        ? 'कृपया प्रतीक्षा करें, डाउनलोड पूरा होते ही ऐप अपने आप रीस्टार्ट होगा।'
        : 'Fetching latest routes & improvements over the air.';

  return (
    <View style={styles.overlay} pointerEvents="auto">
      <LinearGradient
        colors={['#071A4B', '#0A47C2', '#1D4ED8']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      <View style={styles.card}>
        <Animated.View style={[styles.logoRing, emblemStyle]}>
          <OtaMetroEmblem />
        </Animated.View>

        <Text style={styles.title}>{headline}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>

        {/* Animated Metro Track */}
        <View style={styles.trackContainer}>
          <View style={styles.trackRail} />
          <View style={styles.milestonesRow}>
            <View style={[styles.stationNode, styles.stationNodeDone]} />
            <View
              style={[
                styles.stationNode,
                phase === 'restarting' ? styles.stationNodeDone : styles.stationNodeActive,
              ]}
            />
            <View
              style={[
                styles.stationNode,
                phase === 'restarting' ? styles.stationNodeActive : undefined,
              ]}
            />
          </View>

          <Animated.View style={[styles.trainRunner, movingTrainStyle]}>
            <Ionicons name="subway" size={16} color="#0A47C2" />
          </Animated.View>
        </View>

        <Text style={styles.trackCaption}>
          {phase === 'restarting' ? '100% · Restarting...' : 'Expo OTA Live Sync'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 10000,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: radii.lg + 8,
    padding: spacing.lg,
    alignItems: 'center',
    gap: 12,
  },
  logoRing: {
    width: 86,
    height: 86,
    borderRadius: 43,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  subtitle: {
    color: '#DBEAFE',
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  trackContainer: {
    width: 224,
    height: 36,
    justifyContent: 'center',
    marginTop: 6,
    position: 'relative',
  },
  trackRail: {
    position: 'absolute',
    left: 10,
    right: 10,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
  milestonesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
  },
  stationNode: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#64748B',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  stationNodeDone: {
    backgroundColor: '#34D399',
  },
  stationNodeActive: {
    backgroundColor: '#60A5FA',
  },
  trainRunner: {
    position: 'absolute',
    left: 0,
    width: 34,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
  },
  trackCaption: {
    color: '#93C5FD',
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
});
