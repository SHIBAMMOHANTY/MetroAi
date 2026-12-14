import { Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export interface ResponsiveLayoutMetrics {
  readonly width: number;
  readonly height: number;
  readonly isCompactWidth: boolean;
  readonly isCompactHeight: boolean;
  readonly horizontalPadding: number;
  readonly sectionGap: number;
  readonly tabBarHeight: number;
  readonly tabBarBottom: number;
  readonly tabBarHorizontalInset: number;
  readonly tabBarClearance: number;
  readonly topInset: number;
  readonly bottomInset: number;
}

/**
 * Computes responsive spacing, compact breakpoints, and floating glass tab-bar
 * clearance using current window dimensions and safe-area insets.
 */
export function useResponsiveLayout(): ResponsiveLayoutMetrics {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const isCompactWidth = width < 375;
  const isCompactHeight = height < 720;
  const horizontalPadding = isCompactWidth ? 12 : 16;
  const sectionGap = isCompactHeight ? 8 : 11;
  const tabBarHeight = isCompactWidth ? 58 : 62;
  const tabBarBottom =
    Platform.OS === 'android' ? Math.max(insets.bottom + 6, 14) : Math.max(insets.bottom, 10);
  const tabBarHorizontalInset = isCompactWidth ? 12 : 16;
  const tabBarClearance = tabBarHeight + tabBarBottom + 14;

  return {
    width,
    height,
    isCompactWidth,
    isCompactHeight,
    horizontalPadding,
    sectionGap,
    tabBarHeight,
    tabBarBottom,
    tabBarHorizontalInset,
    tabBarClearance,
    topInset: insets.top,
    bottomInset: insets.bottom,
  };
}
