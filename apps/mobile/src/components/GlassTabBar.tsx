import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import type { Tabs } from 'expo-router';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { useIsDarkMode, useThemeColors } from '../theme/ThemeProvider';
import { layout, radii } from '../theme/tokens';

export type GlassTabBarProps = Parameters<
  NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>
>[0];

export function GlassTabBar({ state, descriptors, emitter, navigateToTab }: GlassTabBarProps) {
  const colors = useThemeColors();
  const isDark = useIsDarkMode();
  const metrics = useResponsiveLayout();
  const liquidGlassSupported = isLiquidGlassAvailable();
  const centerIndex = Math.floor(state.routes.length / 2);

  const dockBg = (
    <>
      {liquidGlassSupported ? (
        <GlassView
          glassEffectStyle="regular"
          isInteractive
          colorScheme={isDark ? 'dark' : 'light'}
          tintColor={isDark ? 'rgba(19, 28, 41, 0.48)' : 'rgba(255, 255, 255, 0.48)'}
          style={[
            styles.dockSurface,
            {
              borderColor: isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.88)',
            },
          ]}
        />
      ) : Platform.OS === 'android' ? (
        <View
          style={[
            styles.dockSurface,
            styles.androidDockSurface,
            {
              borderColor: isDark ? 'rgba(147, 197, 253, 0.28)' : 'rgba(255, 255, 255, 0.94)',
              borderTopColor: isDark ? 'rgba(191, 219, 254, 0.36)' : '#FFFFFF',
            },
          ]}
        >
          <LinearGradient
            colors={
              isDark
                ? ['rgba(20, 31, 48, 0.82)', 'rgba(13, 21, 34, 0.72)']
                : ['rgba(255, 255, 255, 0.74)', 'rgba(232, 242, 255, 0.58)']
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          />
          <LinearGradient
            colors={
              isDark
                ? ['rgba(147, 197, 253, 0.16)', 'rgba(255, 255, 255, 0.0)']
                : ['rgba(255, 255, 255, 0.58)', 'rgba(255, 255, 255, 0.0)']
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            pointerEvents="none"
            style={styles.androidDockTopSheen}
          />
        </View>
      ) : (
        <BlurView
          intensity={56}
          tint={isDark ? 'dark' : 'light'}
          style={[
            styles.dockSurface,
            {
              borderColor: isDark ? colors.border : 'rgba(255, 255, 255, 0.94)',
            },
          ]}
        >
          <LinearGradient
            colors={
              isDark
                ? ['rgba(20, 31, 48, 0.82)', 'rgba(13, 21, 34, 0.72)']
                : ['rgba(255, 255, 255, 0.82)', 'rgba(235, 244, 255, 0.70)']
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          />
        </BlurView>
      )}
    </>
  );

  const dockPositionStyle = {
    bottom: metrics.tabBarBottom,
    left: metrics.tabBarHorizontalInset,
    right: metrics.tabBarHorizontalInset,
    height: metrics.tabBarHeight,
  };

  return (
    <View pointerEvents="box-none" style={[styles.dockWrapper, dockPositionStyle]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {dockBg}
      </View>

      <View style={[styles.row, { height: metrics.tabBarHeight }]}>
        {state.routes.map((route, index) => {
          const descriptor = descriptors[route.key];
          const options = descriptor?.options;
          const label =
            typeof options?.tabBarLabel === 'string'
              ? options.tabBarLabel
              : typeof options?.title === 'string'
                ? options.title
                : route.name;

          const isFocused = state.index === index;
          const isCenterOrb = state.routes.length >= 5 && index === centerIndex;

          const onPress = () => {
            const event = emitter?.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event?.defaultPrevented) {
              navigateToTab(route.key);
            }
          };

          const onLongPress = () => {
            emitter?.emit({
              type: 'tabLongPress',
              target: route.key,
            });
          };

          if (isCenterOrb) {
            const orbSize = metrics.isCompactWidth ? 46 : 48;
            return (
              <View key={route.key} style={styles.centerSlot}>
                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={isFocused ? { selected: true } : {}}
                  accessibilityLabel={options?.tabBarAccessibilityLabel ?? label}
                  onPress={onPress}
                  onLongPress={onLongPress}
                  style={({ pressed }) => [
                    styles.centerOrbWrapper,
                    {
                      width: orbSize,
                      height: orbSize,
                      borderRadius: orbSize / 2,
                      opacity: pressed ? 0.88 : 1,
                      transform: [{ translateY: -8 }, { scale: isFocused ? 1.04 : 1 }],
                    },
                  ]}
                >
                  <LinearGradient
                    colors={isFocused ? ['#2563EB', '#0A47C2'] : ['#3B82F6', '#1554D1']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[
                      styles.centerOrbGradient,
                      {
                        borderRadius: orbSize / 2,
                        borderColor: isFocused
                          ? 'rgba(255, 255, 255, 0.95)'
                          : 'rgba(255, 255, 255, 0.78)',
                      },
                    ]}
                  >
                    <Ionicons
                      name="subway"
                      size={metrics.isCompactWidth ? 22 : 24}
                      color="#FFFFFF"
                    />
                  </LinearGradient>
                </Pressable>
              </View>
            );
          }

          const iconColor = isFocused ? colors.accent : colors.textSecondary;

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={options?.tabBarAccessibilityLabel ?? label}
              onPress={onPress}
              onLongPress={onLongPress}
              style={({ pressed }) => [
                styles.tabItem,
                { opacity: pressed ? 0.78 : 1 },
                isFocused
                  ? [
                      styles.tabItemActive,
                      {
                        backgroundColor: isDark
                          ? 'rgba(78, 141, 245, 0.22)'
                          : 'rgba(10, 71, 194, 0.11)',
                      },
                    ]
                  : null,
              ]}
            >
              {options?.tabBarIcon
                ? options.tabBarIcon({
                    focused: isFocused,
                    color: iconColor,
                    size: metrics.isCompactWidth ? 18 : 20,
                  })
                : null}
              <Text
                numberOfLines={1}
                style={[
                  styles.label,
                  {
                    color: iconColor,
                    fontSize: metrics.isCompactWidth ? 10 : 11,
                    fontWeight: isFocused ? '800' : '600',
                  },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dockWrapper: {
    position: 'absolute',
    overflow: 'visible',
    ...(Platform.OS === 'ios'
      ? {
          shadowColor: '#0E2D6B',
          shadowOffset: { width: 0, height: 10 },
          shadowOpacity: 0.16,
          shadowRadius: 20,
        }
      : {}),
  },
  dockSurface: {
    flex: 1,
    borderRadius: radii.pill,
    borderWidth: 1.2,
    overflow: 'hidden',
  },
  androidDockSurface: {
    backgroundColor: 'transparent',
  },
  androidDockTopSheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    gap: 2,
    overflow: 'visible',
  },
  tabItem: {
    flex: 1,
    minHeight: layout.minTouchTarget,
    marginVertical: 5,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  tabItemActive: {
    marginHorizontal: 2,
  },
  centerSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  centerOrbWrapper: {
    ...(Platform.OS === 'ios'
      ? {
          shadowColor: '#1D4ED8',
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.34,
          shadowRadius: 12,
        }
      : {
          elevation: 6,
        }),
  },
  centerOrbGradient: {
    flex: 1,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    letterSpacing: -0.1,
    includeFontPadding: false,
  },
});
