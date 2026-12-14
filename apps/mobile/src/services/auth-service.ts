import { z } from 'zod';

export interface BiometricCapabilities {
  readonly supported: boolean;
  readonly enrolled: boolean;
  readonly hasFace: boolean;
  readonly hasFingerprint: boolean;
  readonly label: string;
}

export interface PublicUserProfile {
  readonly userId: string;
  readonly fullName: string;
  readonly contact: string;
  readonly biometricEnabled: boolean;
  readonly createdAt: string;
}

interface StoredAccountRecord {
  readonly userId: string;
  readonly fullName: string;
  readonly contact: string;
  readonly verifier: string;
  readonly biometricEnabled: boolean;
  readonly createdAt: string;
}

export interface SecureStorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
}

export interface BiometricAuthAdapter {
  hasHardware(): Promise<boolean>;
  isEnrolled(): Promise<boolean>;
  supportedTypes(): Promise<readonly number[]>;
  authenticate(
    promptMessage: string,
  ): Promise<{ readonly success: boolean; readonly error?: string }>;
}

const STORAGE_KEY = 'metroai_auth_account_v1';
const SESSION_ACTIVE_KEY = 'metroai_auth_session_active_v1';
const memoryFallbackStore = new Map<string, string>();

// Exponential FNV-1a mix to avoid storing raw secrets in device store cleanly without node:crypto.
function computeSaltedVerifier(contact: string, password: string, salt: string): string {
  const input = `${salt}:${contact.trim().toLowerCase()}:${password}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let round = 0; round < 64; round++) {
    for (let i = 0; i < input.length; i++) {
      const code = input.charCodeAt(i);
      h1 ^= code + round;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= (code << 5) ^ round;
      h2 = Math.imul(h2, 0x85ebca6b);
    }
  }
  return `${salt}$${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}`;
}

function createSalt(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export const expoSecureStorageAdapter: SecureStorageAdapter = {
  async getItem(key: string): Promise<string | null> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const SecureStore = require('expo-secure-store') as {
        getItemAsync?: (k: string) => Promise<string | null>;
      };
      if (typeof SecureStore.getItemAsync === 'function') {
        return await SecureStore.getItemAsync(key);
      }
    } catch {
      // Fallback for non-native test runtimes
    }
    return memoryFallbackStore.get(key) ?? null;
  },
  async setItem(key: string, value: string): Promise<void> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const SecureStore = require('expo-secure-store') as {
        setItemAsync?: (k: string, v: string) => Promise<void>;
      };
      if (typeof SecureStore.setItemAsync === 'function') {
        await SecureStore.setItemAsync(key, value);
        return;
      }
    } catch {
      // Fallback for non-native test runtimes
    }
    memoryFallbackStore.set(key, value);
  },
  async deleteItem(key: string): Promise<void> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const SecureStore = require('expo-secure-store') as {
        deleteItemAsync?: (k: string) => Promise<void>;
      };
      if (typeof SecureStore.deleteItemAsync === 'function') {
        await SecureStore.deleteItemAsync(key);
        return;
      }
    } catch {
      // Fallback for non-native test runtimes
    }
    memoryFallbackStore.delete(key);
  },
};

export function formatBiometricErrorMessage(rawError?: string): string {
  const code = (rawError ?? '').trim().toLowerCase();
  if (!code || code === 'user_cancel' || code === 'system_cancel' || code === 'app_cancel') {
    return 'Verification paused. Tap below to unlock or enter your PIN.';
  }
  if (code === 'user_fallback') {
    return 'Enter your PIN or password to continue.';
  }
  if (code === 'lockout' || code === 'lockout_permanent') {
    return 'Too many attempts. Use your PIN or password below to unlock.';
  }
  if (code === 'not_enrolled' || code === 'passcode_not_set') {
    return 'No Face ID or Fingerprint enrolled on device. Use your PIN below.';
  }
  if (code === 'authentication_failed') {
    return 'Could not recognize face or fingerprint. Try again or use PIN.';
  }
  return rawError ?? 'Biometric verification unavailable. Use your PIN.';
}

export const expoBiometricAdapter: BiometricAuthAdapter = {
  async hasHardware(): Promise<boolean> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const LocalAuth = require('expo-local-authentication') as {
        hasHardwareAsync?: () => Promise<boolean>;
      };
      return typeof LocalAuth.hasHardwareAsync === 'function'
        ? await LocalAuth.hasHardwareAsync()
        : false;
    } catch {
      return false;
    }
  },
  async isEnrolled(): Promise<boolean> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const LocalAuth = require('expo-local-authentication') as {
        isEnrolledAsync?: () => Promise<boolean>;
      };
      return typeof LocalAuth.isEnrolledAsync === 'function'
        ? await LocalAuth.isEnrolledAsync()
        : false;
    } catch {
      return false;
    }
  },
  async supportedTypes(): Promise<readonly number[]> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const LocalAuth = require('expo-local-authentication') as {
        supportedAuthenticationTypesAsync?: () => Promise<number[]>;
      };
      return typeof LocalAuth.supportedAuthenticationTypesAsync === 'function'
        ? await LocalAuth.supportedAuthenticationTypesAsync()
        : [];
    } catch {
      return [];
    }
  },
  async authenticate(
    promptMessage: string,
  ): Promise<{ readonly success: boolean; readonly error?: string }> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const LocalAuth = require('expo-local-authentication') as {
        authenticateAsync?: (opts: {
          promptMessage: string;
          cancelLabel?: string;
          fallbackLabel?: string;
        }) => Promise<{ success: boolean; error?: string }>;
      };
      if (typeof LocalAuth.authenticateAsync !== 'function') {
        return {
          success: false,
          error: 'Biometric authentication is unavailable on this runtime.',
        };
      }
      const res = await LocalAuth.authenticateAsync({
        promptMessage,
        cancelLabel: 'Cancel',
        fallbackLabel: 'Use PIN',
      });
      return res.success
        ? { success: true }
        : { success: false, error: formatBiometricErrorMessage(res.error) };
    } catch {
      return { success: false, error: 'Biometric prompt could not start.' };
    }
  },
};

export const LoginInputSchema = z.object({
  contact: z.string().trim().min(3, 'Enter valid mobile number or email'),
  password: z.string().min(4, 'Enter at least 4 characters / PIN'),
});

export const RegisterInputSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(80),
  contact: z.string().trim().min(3, 'Enter mobile number or email').max(120),
  password: z.string().min(4, 'Password / PIN must be at least 4 characters').max(64),
});

const StoredRecordSchema = z.object({
  userId: z.string().min(1),
  fullName: z.string().min(1),
  contact: z.string().min(1),
  verifier: z.string().min(1),
  biometricEnabled: z.boolean(),
  createdAt: z.string().min(1),
});

function toPublicProfile(record: StoredAccountRecord): PublicUserProfile {
  return {
    userId: record.userId,
    fullName: record.fullName,
    contact: record.contact,
    biometricEnabled: record.biometricEnabled,
    createdAt: record.createdAt,
  };
}

async function readRecord(storage: SecureStorageAdapter): Promise<StoredAccountRecord | null> {
  const raw = await storage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = StoredRecordSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

// AuthenticationType constants in expo-local-authentication: 1 = FINGERPRINT, 2 = FACIAL_RECOGNITION
export async function checkBiometricSupport(
  adapter: BiometricAuthAdapter = expoBiometricAdapter,
): Promise<BiometricCapabilities> {
  const [supported, enrolled, types] = await Promise.all([
    adapter.hasHardware(),
    adapter.isEnrolled(),
    adapter.supportedTypes(),
  ]);

  const hasFingerprint = types.includes(1);
  const hasFace = types.includes(2);
  const label =
    hasFace && hasFingerprint
      ? 'Face ID & Fingerprint'
      : hasFace
        ? 'Face Auth'
        : hasFingerprint
          ? 'Fingerprint'
          : 'Biometric';

  return {
    supported,
    enrolled,
    hasFace,
    hasFingerprint,
    label,
  };
}

export async function getSavedProfileSummary(
  storage: SecureStorageAdapter = expoSecureStorageAdapter,
): Promise<PublicUserProfile | null> {
  const rec = await readRecord(storage);
  return rec ? toPublicProfile(rec) : null;
}

export async function setAuthSessionActive(
  active: boolean,
  storage: SecureStorageAdapter = expoSecureStorageAdapter,
): Promise<void> {
  if (active) {
    await storage.setItem(SESSION_ACTIVE_KEY, '1');
  } else {
    await storage.deleteItem(SESSION_ACTIVE_KEY);
  }
}

export async function isAuthSessionActive(
  storage: SecureStorageAdapter = expoSecureStorageAdapter,
): Promise<boolean> {
  return (await storage.getItem(SESSION_ACTIVE_KEY)) === '1';
}

export async function restoreActiveAuthSession(
  storage: SecureStorageAdapter = expoSecureStorageAdapter,
): Promise<{
  readonly signedIn: boolean;
  readonly profile: PublicUserProfile | null;
  readonly requiresBiometricUnlock: boolean;
}> {
  const [active, stored] = await Promise.all([isAuthSessionActive(storage), readRecord(storage)]);
  if (!active || !stored) {
    return { signedIn: false, profile: null, requiresBiometricUnlock: false };
  }
  return {
    signedIn: true,
    profile: toPublicProfile(stored),
    requiresBiometricUnlock: stored.biometricEnabled,
  };
}

export async function signOutAuthSession(
  storage: SecureStorageAdapter = expoSecureStorageAdapter,
): Promise<void> {
  await storage.deleteItem(SESSION_ACTIVE_KEY);
}

export async function registerCommuterProfile(
  params: {
    readonly fullName: string;
    readonly contact: string;
    readonly password: string;
    readonly enableBiometrics: boolean;
  },
  deps: {
    readonly storage?: SecureStorageAdapter;
    readonly biometrics?: BiometricAuthAdapter;
  } = {},
): Promise<PublicUserProfile> {
  const validated = RegisterInputSchema.parse(params);
  const storage = deps.storage ?? expoSecureStorageAdapter;
  const biometrics = deps.biometrics ?? expoBiometricAdapter;

  let biometricEnabled = false;
  if (params.enableBiometrics) {
    const caps = await checkBiometricSupport(biometrics);
    if (caps.supported && caps.enrolled) {
      const authRes = await biometrics.authenticate(
        'Verify Face ID or Fingerprint to enable quick unlock',
      );
      biometricEnabled = authRes.success;
    }
  }

  const salt = createSalt();
  const record: StoredAccountRecord = {
    userId: `usr-${Date.now().toString(36)}`,
    fullName: validated.fullName,
    contact: validated.contact,
    verifier: computeSaltedVerifier(validated.contact, validated.password, salt),
    biometricEnabled,
    createdAt: new Date().toISOString(),
  };

  await storage.setItem(STORAGE_KEY, JSON.stringify(record));
  await setAuthSessionActive(true, storage);
  return toPublicProfile(record);
}

export async function loginWithCredentials(
  params: {
    readonly contact: string;
    readonly password: string;
  },
  storage: SecureStorageAdapter = expoSecureStorageAdapter,
): Promise<
  | { readonly ok: true; readonly profile: PublicUserProfile }
  | { readonly ok: false; readonly message: string }
> {
  const validated = LoginInputSchema.parse(params);
  const stored = await readRecord(storage);
  if (!stored) {
    return {
      ok: false,
      message: 'No registered commuter account found on this device. Register first.',
    };
  }

  const [salt] = stored.verifier.split('$');
  const candidate = computeSaltedVerifier(validated.contact, validated.password, salt ?? '');
  if (
    stored.contact.trim().toLowerCase() !== validated.contact.trim().toLowerCase() ||
    candidate !== stored.verifier
  ) {
    return { ok: false, message: 'Invalid contact or PIN/password.' };
  }

  await setAuthSessionActive(true, storage);
  return { ok: true, profile: toPublicProfile(stored) };
}

export async function loginWithBiometrics(
  deps: {
    readonly storage?: SecureStorageAdapter;
    readonly biometrics?: BiometricAuthAdapter;
  } = {},
): Promise<
  | { readonly ok: true; readonly profile: PublicUserProfile }
  | { readonly ok: false; readonly message: string }
> {
  const storage = deps.storage ?? expoSecureStorageAdapter;
  const biometrics = deps.biometrics ?? expoBiometricAdapter;

  const stored = await readRecord(storage);
  if (!stored) {
    return {
      ok: false,
      message: 'Register an account first before enabling Face / Fingerprint sign-in.',
    };
  }
  if (!stored.biometricEnabled) {
    return { ok: false, message: 'Face / Fingerprint sign-in is not enabled on this profile yet.' };
  }

  const caps = await checkBiometricSupport(biometrics);
  if (!caps.supported || !caps.enrolled) {
    return { ok: false, message: 'No Face ID or Fingerprint enrolled on this device.' };
  }

  const res = await biometrics.authenticate(`Unlock MetroAI as ${stored.fullName}`);
  if (!res.success) {
    return { ok: false, message: formatBiometricErrorMessage(res.error) };
  }

  await setAuthSessionActive(true, storage);
  return { ok: true, profile: toPublicProfile(stored) };
}

export async function setProfileBiometricsEnabled(
  enabled: boolean,
  deps: {
    readonly storage?: SecureStorageAdapter;
    readonly biometrics?: BiometricAuthAdapter;
  } = {},
): Promise<
  | { readonly ok: true; readonly profile: PublicUserProfile }
  | { readonly ok: false; readonly message: string }
> {
  const storage = deps.storage ?? expoSecureStorageAdapter;
  const biometrics = deps.biometrics ?? expoBiometricAdapter;
  const stored = await readRecord(storage);
  if (!stored) {
    return { ok: false, message: 'Login or register first.' };
  }

  if (enabled) {
    const caps = await checkBiometricSupport(biometrics);
    if (!caps.supported || !caps.enrolled) {
      return { ok: false, message: 'Enroll Face ID or Fingerprint in device Settings first.' };
    }
    const authRes = await biometrics.authenticate('Confirm Face ID or Fingerprint for MetroAI');
    if (!authRes.success) {
      return { ok: false, message: authRes.error ?? 'Biometric verification cancelled.' };
    }
  }

  const next: StoredAccountRecord = {
    ...stored,
    biometricEnabled: enabled,
  };
  await storage.setItem(STORAGE_KEY, JSON.stringify(next));
  return { ok: true, profile: toPublicProfile(next) };
}

export async function clearStoredAuthAccount(
  storage: SecureStorageAdapter = expoSecureStorageAdapter,
): Promise<void> {
  await Promise.all([storage.deleteItem(STORAGE_KEY), storage.deleteItem(SESSION_ACTIVE_KEY)]);
}
