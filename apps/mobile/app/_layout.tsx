import { QueryClientProvider } from '@tanstack/react-query';
import {
  Stack,
  useRootNavigationState,
  useRouter,
  useSegments,
  type ErrorBoundaryProps,
} from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AnimatedSplashOverlay } from '../src/components/AnimatedSplashOverlay';
import { BiometricAppLockOverlay } from '../src/components/BiometricAppLockOverlay';
import { GlobalInterchangeNavigator } from '../src/components/GlobalInterchangeNavigator';
import { OtaUpdateOverlay } from '../src/components/OtaUpdateOverlay';
import { useAppPrefetch } from '../src/hooks/useAppPrefetch';

function PrefetchController() {
  useAppPrefetch();
  return null;
}
import { createAppQueryClient } from '../src/services/query-client';
import { useSessionStore } from '../src/state/session-store';
import { ThemeProvider, useIsDarkMode, useThemeColors } from '../src/theme/ThemeProvider';

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <SafeAreaView style={errorStyles.root}>
      <View style={errorStyles.card}>
        <Text style={errorStyles.title}>MetroAI hit a display hiccup</Text>
        <Text style={errorStyles.message}>{error.message}</Text>
        <Pressable accessibilityRole="button" onPress={() => void retry()} style={errorStyles.btn}>
          <Text style={errorStyles.btnText}>Reload Screen</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function ThemedRootContent({
  splashDone,
  onSplashFinish,
}: {
  readonly splashDone: boolean;
  readonly onSplashFinish: () => void;
}) {
  const colors = useThemeColors();
  const isDark = useIsDarkMode();

  return (
    <View style={[errorStyles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <OnboardingGate />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="route-details" />
        <Stack.Screen name="benefits" />
      </Stack>
      <PrefetchController />
      <GlobalInterchangeNavigator />
      <BiometricAppLockOverlay enabled={splashDone} />
      <OtaUpdateOverlay />
      {!splashDone ? <AnimatedSplashOverlay onFinish={onSplashFinish} /> : null}
    </View>
  );
}

function OnboardingGate() {
  const hasCompletedOnboarding = useSessionStore((s) => s.hasCompletedOnboarding);
  const hasHydratedPreferences = useSessionStore((s) => s.hasHydratedPreferences);
  const segments = useSegments();
  const router = useRouter();
  const navigationState = useRootNavigationState();

  useEffect(() => {
    if (!navigationState?.key || !hasHydratedPreferences) return;
    const inOnboarding = segments[0] === 'onboarding';
    if (!hasCompletedOnboarding && !inOnboarding) {
      router.replace('/onboarding');
    } else if (hasCompletedOnboarding && inOnboarding) {
      router.replace('/(tabs)');
    }
  }, [hasCompletedOnboarding, hasHydratedPreferences, navigationState?.key, router, segments]);

  return null;
}

export default function RootLayout() {
  const [queryClient] = useState(() => createAppQueryClient());
  const [splashDone, setSplashDone] = useState(false);
  const hydratePreferences = useSessionStore((s) => s.hydratePreferences);

  useEffect(() => {
    void hydratePreferences();
  }, [hydratePreferences]);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ThemedRootContent splashDone={splashDone} onSplashFinish={() => setSplashDone(true)} />
      </ThemeProvider>
    </QueryClientProvider>
  );
}

const errorStyles = StyleSheet.create({
  container: {
    flex: 1,
  },
  root: {
    flex: 1,
    backgroundColor: '#0A47C2',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    padding: 20,
    gap: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F1B33',
  },
  message: {
    fontSize: 13,
    color: '#4A5B7A',
  },
  btn: {
    marginTop: 4,
    minHeight: 44,
    borderRadius: 999,
    backgroundColor: '#0A47C2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
