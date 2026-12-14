import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/**
 * Pure vector MetroAI emblem (geometric M + front metro train + rails).
 */
export function MetroAiLogoMark({ size = 24 }: { readonly size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <Path
        d="M16 80V22C16 19.8 17.8 18 20 18H29.5C31.1 18 32.6 18.7 33.6 20L50 40.5L66.4 20C67.4 18.7 68.9 18 70.5 18H80C82.2 18 84 19.8 84 22V80C84 82.2 82.2 84 80 84H72C69.8 84 68 82.2 68 80V44.5L53.8 61.5C51.8 63.8 48.2 63.8 46.2 61.5L32 44.5V80C32 82.2 30.2 84 28 84H20C17.8 84 16 82.2 16 80Z"
        fill="#FFFFFF"
      />
      <Rect x="39" y="57" width="22" height="21" rx="7" fill="#FFFFFF" />
      <Rect x="43" y="61" width="14" height="6.5" rx="2.5" fill="#0A47C2" />
      <Circle cx="44.5" cy="72" r="2" fill="#0A47C2" />
      <Circle cx="55.5" cy="72" r="2" fill="#0A47C2" />
      <Path d="M43 79L36 88H41.5L47 79H43Z" fill="#93C5FD" />
      <Path d="M57 79L64 88H58.5L53 79H57Z" fill="#93C5FD" />
    </Svg>
  );
}

/**
 * Branded MetroAI rounded-square app emblem for headers and modal cards.
 */
export function MetroAiLogoBadge({ size = 34 }: { readonly size?: number }) {
  const radius = Math.round(size * 0.3);
  const markSize = Math.round(size * 0.68);
  return (
    <LinearGradient
      colors={['#2563EB', '#0A47C2']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: radius,
        },
      ]}
    >
      <View pointerEvents="none" style={styles.innerCenter}>
        <MetroAiLogoMark size={markSize} />
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  innerCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
