import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/**
 * Pure vector MetroAI emblem so the animated launch splash renders on frame 0
 * with zero async PNG download or decode delay.
 */
function MetroVectorMark() {
  return (
    <Svg width={68} height={68} viewBox="0 0 100 100" fill="none">
      {/* Bold geometric M arches */}
      <Path
        d="M16 80V22C16 19.8 17.8 18 20 18H29.5C31.1 18 32.6 18.7 33.6 20L50 40.5L66.4 20C67.4 18.7 68.9 18 70.5 18H80C82.2 18 84 19.8 84 22V80C84 82.2 82.2 84 80 84H72C69.8 84 68 82.2 68 80V44.5L53.8 61.5C51.8 63.8 48.2 63.8 46.2 61.5L32 44.5V80C32 82.2 30.2 84 28 84H20C17.8 84 16 82.2 16 80Z"
        fill="#FFFFFF"
      />
      {/* Front-facing metro train integrated beneath M bridge */}
      <Rect x="39" y="57" width="22" height="21" rx="7" fill="#FFFFFF" />
      <Rect x="43" y="61" width="14" height="6.5" rx="2.5" fill="#0A47C2" />
      <Circle cx="44.5" cy="72" r="2" fill="#0A47C2" />
      <Circle cx="55.5" cy="72" r="2" fill="#0A47C2" />
      {/* Converging metro rails */}
      <Path d="M43 79L36 88H41.5L47 79H43Z" fill="#93C5FD" />
      <Path d="M57 79L64 88H58.5L53 79H57Z" fill="#93C5FD" />
    </Svg>
  );
}

/**
 * Animated launch overlay using native-driven Reanimated transitions with
 * reduced-motion respect. Unmounts cleanly after exit fade.
 */
export function AnimatedSplashOverlay({ onFinish }: { readonly onFinish: () => void }) {
  const reducedMotion = useReducedMotion();

  const overlayOpacity = useSharedValue(1);
  const logoScale = useSharedValue(reducedMotion ? 1 : 0.72);
  const logoOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const titleTranslateY = useSharedValue(reducedMotion ? 0 : 18);
  const titleOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const railProgress = useSharedValue(reducedMotion ? 1 : 0);
  const ringScale = useSharedValue(reducedMotion ? 1.15 : 0.72);
  const ringOpacity = useSharedValue(reducedMotion ? 0 : 0.65);

  useEffect(() => {
    const exitDelay = reducedMotion ? 450 : 1450;
    const exitDuration = reducedMotion ? 200 : 380;

    if (!reducedMotion) {
      logoOpacity.value = withTiming(1, { duration: 360, easing: Easing.out(Easing.cubic) });
      logoScale.value = withSpring(1, { damping: 14, stiffness: 150 });

      ringScale.value = withTiming(1.55, { duration: 1050, easing: Easing.out(Easing.quad) });
      ringOpacity.value = withTiming(0, { duration: 1050, easing: Easing.out(Easing.quad) });

      titleOpacity.value = withDelay(
        140,
        withTiming(1, { duration: 400, easing: Easing.out(Easing.cubic) }),
      );
      titleTranslateY.value = withDelay(
        140,
        withTiming(0, { duration: 400, easing: Easing.out(Easing.cubic) }),
      );

      railProgress.value = withDelay(
        180,
        withTiming(1, { duration: 1050, easing: Easing.inOut(Easing.cubic) }),
      );
    }

    overlayOpacity.value = withDelay(
      exitDelay,
      withTiming(0, { duration: exitDuration, easing: Easing.out(Easing.quad) }, (finished) => {
        if (finished) {
          runOnJS(onFinish)();
        }
      }),
    );

    const fallbackTimer = setTimeout(onFinish, exitDelay + exitDuration + 350);
    return () => clearTimeout(fallbackTimer);
  }, [
    logoOpacity,
    logoScale,
    onFinish,
    overlayOpacity,
    railProgress,
    reducedMotion,
    ringOpacity,
    ringScale,
    titleOpacity,
    titleTranslateY,
  ]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  const logoWrapStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
    transform: [{ scale: logoScale.value }],
  }));

  const ringStyle = useAnimatedStyle(() => ({
    opacity: ringOpacity.value,
    transform: [{ scale: ringScale.value }],
  }));

  const textGroupStyle = useAnimatedStyle(() => ({
    opacity: titleOpacity.value,
    transform: [{ translateY: titleTranslateY.value }],
  }));

  const railFillStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: railProgress.value }],
  }));

  return (
    <Animated.View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading MetroAI"
      style={[styles.overlay, containerStyle]}
    >
      <LinearGradient
        colors={['#061E63', '#0A47C2', '#2563EB']}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Ambient glass glow orbs */}
      <View style={styles.glowOrbTop} pointerEvents="none" />
      <View style={styles.glowOrbBottom} pointerEvents="none" />

      <View style={styles.centerStage}>
        <View style={styles.emblemStack}>
          <Animated.View style={[styles.pulseRing, ringStyle]} />
          <Animated.View style={[styles.iconFrame, logoWrapStyle]}>
            <LinearGradient
              colors={['rgba(255,255,255,0.22)', 'rgba(255,255,255,0.08)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.iconGlassFill}
            >
              <MetroVectorMark />
            </LinearGradient>
          </Animated.View>
        </View>

        <Animated.View style={[styles.brandBlock, textGroupStyle]}>
          <Text style={styles.brandTitle}>MetroAI</Text>
          <Text style={styles.brandSubtitle}>Smart Multi-City Metro Companion</Text>
        </Animated.View>

        <View style={styles.railTrack}>
          <Animated.View style={[styles.railFill, railFillStyle]} />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 999,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  glowOrbTop: {
    position: 'absolute',
    top: -110,
    right: -80,
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: 'rgba(96, 165, 250, 0.24)',
  },
  glowOrbBottom: {
    position: 'absolute',
    bottom: -120,
    left: -90,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
  },
  centerStage: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    paddingHorizontal: 32,
  },
  emblemStack: {
    width: 128,
    height: 128,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: {
    position: 'absolute',
    width: 124,
    height: 124,
    borderRadius: 34,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.65)',
  },
  iconFrame: {
    width: 108,
    height: 108,
    borderRadius: 30,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.48)',
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 10,
  },
  iconGlassFill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandBlock: {
    alignItems: 'center',
    gap: 5,
  },
  brandTitle: {
    color: '#FFFFFF',
    fontSize: 33,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  brandSubtitle: {
    color: 'rgba(226, 232, 240, 0.92)',
    fontSize: 13.5,
    fontWeight: '600',
  },
  railTrack: {
    width: 156,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.22)',
    overflow: 'hidden',
    marginTop: 4,
  },
  railFill: {
    width: '100%',
    height: '100%',
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
    transformOrigin: 'left',
  },
});
