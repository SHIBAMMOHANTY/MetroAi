export type OtaUpdatePhase =
  'idle' | 'checking' | 'downloading' | 'restarting' | 'up_to_date' | 'error';

export interface OtaRuntimeInfo {
  readonly isEnabled: boolean;
  readonly channel: string | null;
  readonly runtimeVersion: string | null;
  readonly updateId: string | null;
}

export interface UpdatesAdapter {
  readonly isEnabled: boolean;
  readonly channel: string | null;
  readonly runtimeVersion: string | null;
  readonly updateId: string | null;
  checkForUpdateAsync(): Promise<{ readonly isAvailable: boolean }>;
  fetchUpdateAsync(): Promise<{ readonly isNew: boolean }>;
  reloadAsync(): Promise<void>;
}

interface RawExpoUpdatesModule {
  isEnabled?: boolean;
  channel?: string | null;
  runtimeVersion?: string | null;
  updateId?: string | null;
  checkForUpdateAsync?: () => Promise<{ isAvailable: boolean }>;
  fetchUpdateAsync?: () => Promise<{ isNew: boolean }>;
  reloadAsync?: () => Promise<void>;
}

function getExpoUpdatesModule(): RawExpoUpdatesModule | null {
  try {
    // Dynamic require preserves Vitest/Node compatibility when native expo-updates is absent.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-updates') as RawExpoUpdatesModule;
  } catch {
    return null;
  }
}

export function createExpoUpdatesAdapter(): UpdatesAdapter {
  const mod = getExpoUpdatesModule();
  return {
    isEnabled: Boolean(mod?.isEnabled),
    channel: mod?.channel ?? null,
    runtimeVersion: mod?.runtimeVersion ?? null,
    updateId: mod?.updateId ?? null,
    async checkForUpdateAsync() {
      if (typeof mod?.checkForUpdateAsync !== 'function') {
        return { isAvailable: false };
      }
      return mod.checkForUpdateAsync();
    },
    async fetchUpdateAsync() {
      if (typeof mod?.fetchUpdateAsync !== 'function') {
        return { isNew: false };
      }
      return mod.fetchUpdateAsync();
    },
    async reloadAsync() {
      if (typeof mod?.reloadAsync === 'function') {
        await mod.reloadAsync();
      }
    },
  };
}

export function getOtaRuntimeInfo(): OtaRuntimeInfo {
  const adapter = createExpoUpdatesAdapter();
  return {
    isEnabled: adapter.isEnabled,
    channel: adapter.channel,
    runtimeVersion: adapter.runtimeVersion,
    updateId: adapter.updateId,
  };
}

/**
 * Runs on-open OTA check -> download -> automatic restart when an update is published.
 * Never throws or blocks offline commuters if the OTA server is unreachable.
 */
export async function runOtaCheckAndUpdateFlow(
  adapter: UpdatesAdapter = createExpoUpdatesAdapter(),
  options?: {
    readonly isDev?: boolean;
    readonly restartDelayMs?: number;
    readonly onPhaseChange?: (phase: OtaUpdatePhase) => void;
  },
): Promise<OtaUpdatePhase> {
  const notify = options?.onPhaseChange ?? (() => undefined);

  if (options?.isDev || !adapter.isEnabled) {
    notify('idle');
    return 'idle';
  }

  try {
    notify('checking');
    const check = await adapter.checkForUpdateAsync();
    if (!check.isAvailable) {
      notify('up_to_date');
      return 'up_to_date';
    }

    notify('downloading');
    await adapter.fetchUpdateAsync();

    notify('restarting');
    const delayMs = options?.restartDelayMs ?? 600;
    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    await adapter.reloadAsync();
    return 'restarting';
  } catch {
    notify('error');
    return 'error';
  }
}
