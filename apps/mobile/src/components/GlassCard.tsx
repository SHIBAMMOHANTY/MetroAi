import { BlurView } from 'expo-blur';
import { GlassView, type GlassStyle, isLiquidGlassAvailable } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState, type ComponentRef, type RefObject } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useIsDarkMode } from '../theme/ThemeProvider';
import { radii } from '../theme/tokens';

export type BlurTargetRef = RefObject<ComponentRef<typeof View> | null>;

export interface GlassCardProps {
  readonly children: React.ReactNode;
  readonly style?: StyleProp<ViewStyle>;
  readonly contentStyle?: StyleProp<ViewStyle>;
  readonly glassEffectStyle?: GlassStyle;
  readonly isInteractive?: boolean;
  readonly blurTarget?: BlurTargetRef;
  readonly intensity?: number;
  readonly accentBottomColor?: string;
}

/**
 * Tracks when a sibling BlurTargetView ref has attached on Android so
 * `dimezisBlurView` reliably binds its native target handle on first render.
 */
export function useResolvedBlurTarget(blurTarget?: BlurTargetRef): boolean {
  const [bound, setBound] = useState(() => Boolean(blurTarget?.current));

  useEffect(() => {
    if (!blurTarget) return;
    if (blurTarget.current && !bound) {
      setBound(true);
      return;
    }
    if (!bound) {
      const id = requestAnimationFrame(() => {
        if (blurTarget.current) {
          setBound(true);
        }
      });
      return () => cancelAnimationFrame(id);
    }
    return undefined;
  }, [blurTarget, bound]);

  return bound;
}

/**
 * Renders native Apple Liquid Glass (`expo-glass-effect`) on supported iOS,
 * native UIVisualEffect blur on fallback iOS, and matching translucent frosted
 * glass (`dimezisBlurView` + specular rim, zero elevation shadow mud) on Android.
 */
export function GlassCard({
  children,
  style,
  contentStyle,
  glassEffectStyle = 'regular',
  isInteractive = false,
  blurTarget,
  intensity = 46,
}: GlassCardProps) {
  const isDark = useIsDarkMode();
  const androidBlurBound = useResolvedBlurTarget(
    Platform.OS === 'android' ? blurTarget : undefined,
  );

  // Uniform glass rim across iOS and Android without heavy colored bottom stripes.

  if (isLiquidGlassAvailable()) {
    return (
      <GlassView
        glassEffectStyle={glassEffectStyle}
        isInteractive={isInteractive}
        colorScheme={isDark ? 'dark' : 'light'}
        tintColor={isDark ? 'rgba(19, 28, 41, 0.28)' : 'rgba(255, 255, 255, 0.24)'}
        style={[
          styles.iosGlassBase,
          {
            borderColor: isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(255, 255, 255, 0.72)',
          },
          style,
        ]}
      >
        <View style={contentStyle}>{children}</View>
      </GlassView>
    );
  }

  if (Platform.OS === 'android') {
    const useNativeBackdropBlur = Boolean(blurTarget);
    const tintGradient: readonly [string, string] = useNativeBackdropBlur
      ? isDark
        ? ['rgba(24, 36, 56, 0.50)', 'rgba(14, 22, 36, 0.34)']
        : ['rgba(255, 255, 255, 0.48)', 'rgba(240, 247, 255, 0.26)']
      : isDark
        ? ['rgba(22, 34, 54, 0.80)', 'rgba(13, 21, 34, 0.68)']
        : ['rgba(255, 255, 255, 0.72)', 'rgba(236, 245, 255, 0.56)'];

    const glassChrome = (
      <>
        <LinearGradient
          colors={tintGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          colors={
            isDark
              ? ['rgba(147, 197, 253, 0.18)', 'rgba(255, 255, 255, 0.0)']
              : ['rgba(255, 255, 255, 0.48)', 'rgba(255, 255, 255, 0.0)']
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          pointerEvents="none"
          style={styles.topSpecularSheen}
        />
        <View style={contentStyle}>{children}</View>
      </>
    );

    const androidContainerStyle = [
      styles.androidGlassBase,
      {
        borderColor: isDark ? 'rgba(147, 197, 253, 0.24)' : 'rgba(255, 255, 255, 0.74)',
        borderTopColor: isDark ? 'rgba(191, 219, 254, 0.32)' : 'rgba(255, 255, 255, 0.92)',
      },
      style,
    ];

    if (useNativeBackdropBlur && blurTarget) {
      return (
        <BlurView
          key={androidBlurBound ? 'android-blur-bound' : 'android-blur-init'}
          intensity={isDark ? Math.max(intensity, 44) : Math.min(Math.max(intensity, 42), 48)}
          tint={isDark ? 'dark' : 'light'}
          blurMethod="dimezisBlurView"
          blurTarget={blurTarget}
          style={androidContainerStyle}
        >
          {glassChrome}
        </BlurView>
      );
    }

    return <View style={androidContainerStyle}>{glassChrome}</View>;
  }

  return (
    <BlurView
      intensity={intensity}
      tint={isDark ? 'dark' : 'light'}
      blurMethod={blurTarget ? 'dimezisBlurView' : 'none'}
      {...(blurTarget ? { blurTarget } : {})}
      style={[
        styles.iosGlassBase,
        {
          borderColor: isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(255, 255, 255, 0.88)',
        },
        style,
      ]}
    >
      <LinearGradient
        colors={
          isDark
            ? ['rgba(26, 38, 56, 0.56)', 'rgba(15, 23, 36, 0.38)']
            : ['rgba(255, 255, 255, 0.52)', 'rgba(240, 246, 255, 0.26)']
        }
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      />
      <View style={contentStyle}>{children}</View>
    </BlurView>
  );
}

const styles = StyleSheet.create({
  iosGlassBase: {
    borderRadius: radii.lg + 2,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#133168',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
  },
  androidGlassBase: {
    borderRadius: radii.lg + 2,
    borderWidth: 1.15,
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  topSpecularSheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 18,
  },
});
