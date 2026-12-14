import { type AppLifecycleState, resolveAdaptivePollingIntervalMs } from '@metroai/domain';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useSessionStore } from '../state/session-store';

function toLifecycleState(status: string | null | undefined): AppLifecycleState {
  if (status === 'active' || status === 'background' || status === 'inactive') {
    return status;
  }
  return 'unknown';
}

export function useAdaptivePolling(isOffline = false) {
  const tier = useSessionStore((s) => s.updateFrequencyTier);
  const [appState, setAppState] = useState<AppLifecycleState>(() =>
    toLifecycleState(AppState.currentState),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      setAppState(toLifecycleState(next));
    });
    return () => subscription.remove();
  }, []);

  const refetchInterval = resolveAdaptivePollingIntervalMs({
    tier,
    appState,
    isOffline,
  });

  return {
    tier,
    appState,
    refetchInterval,
  };
}
