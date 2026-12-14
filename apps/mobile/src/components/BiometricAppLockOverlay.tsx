import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  checkBiometricSupport,
  loginWithBiometrics,
  loginWithCredentials,
  type BiometricCapabilities,
} from '../services/auth-service';
import { useSessionStore } from '../state/session-store';
import { useThemeColors } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { MetroAiLogoMark } from './MetroAiLogo';

/**
 * Keeps the user's logged-in session intact across app closes while prompting
 * Face ID / Fingerprint immediately on launch when biometric lock is enabled.
 */
export function BiometricAppLockOverlay({ enabled }: { readonly enabled: boolean }) {
  const colors = useThemeColors();
  const authUser = useSessionStore((s) => s.authUser);
  const authLockPending = useSessionStore((s) => s.authLockPending);
  const unlockAuthSession = useSessionStore((s) => s.unlockAuthSession);
  const signOut = useSessionStore((s) => s.signOut);

  const [bioCaps, setBioCaps] = useState<BiometricCapabilities | null>(null);
  const [showPinFallback, setShowPinFallback] = useState(false);
  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const autoPromptedRef = useRef(false);

  const isLocked = enabled && authUser !== null && authLockPending;

  const triggerBiometricPrompt = useCallback(async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      const caps = await checkBiometricSupport();
      setBioCaps(caps);
      if (!caps.supported || !caps.enrolled) {
        setShowPinFallback(true);
        setErrorMsg('No Face ID or Fingerprint enrolled on device. Enter your PIN to unlock.');
        return;
      }
      const res = await loginWithBiometrics();
      if (res.ok) {
        unlockAuthSession();
        return;
      }
      setErrorMsg(res.message);
    } finally {
      setBusy(false);
    }
  }, [unlockAuthSession]);

  useEffect(() => {
    if (!isLocked) {
      autoPromptedRef.current = false;
      setPin('');
      setErrorMsg(null);
      setShowPinFallback(false);
      return;
    }
    if (!autoPromptedRef.current) {
      autoPromptedRef.current = true;
      void triggerBiometricPrompt();
    }
  }, [isLocked, triggerBiometricPrompt]);

  const handlePinUnlock = async () => {
    if (!authUser) return;
    if (pin.trim().length < 4) {
      setErrorMsg('Enter your 4+ character PIN or password.');
      return;
    }
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await loginWithCredentials({
        contact: authUser.contact,
        password: pin,
      });
      if (!res.ok) {
        setErrorMsg(res.message);
        return;
      }
      setPin('');
      unlockAuthSession();
    } finally {
      setBusy(false);
    }
  };

  if (!isLocked || !authUser) {
    return null;
  }

  return (
    <View style={[StyleSheet.absoluteFill, styles.overlayRoot]}>
      <LinearGradient
        colors={['#0A47C2', '#1D4ED8', '#0F1B33']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.centerWrap}
        >
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            <MetroAiLogoMark size={56} />
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              Welcome back, {authUser.fullName.split(' ')[0]}
            </Text>
            <Text style={[typography.caption, styles.subtitle, { color: colors.textSecondary }]}>
              Verify {bioCaps?.label ?? 'Face ID or Fingerprint'} to continue to your MetroAI
              account
            </Text>

            {errorMsg ? (
              <View style={[styles.errorBox, { backgroundColor: colors.dangerBg }]}>
                <Text
                  style={[typography.caption, { color: colors.dangerText, textAlign: 'center' }]}
                >
                  {errorMsg}
                </Text>
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => void triggerBiometricPrompt()}
              style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
            >
              <Ionicons
                name={bioCaps?.hasFace ? 'scan-outline' : 'finger-print'}
                size={20}
                color="#FFFFFF"
              />
              <Text style={styles.primaryBtnText}>
                {busy ? 'Verifying...' : `Unlock with ${bioCaps?.label ?? 'Face ID / Fingerprint'}`}
              </Text>
            </Pressable>

            {showPinFallback ? (
              <View style={styles.pinBox}>
                <TextInput
                  placeholder="Enter your PIN / password"
                  placeholderTextColor={colors.textSecondary}
                  secureTextEntry
                  value={pin}
                  onChangeText={setPin}
                  style={[
                    styles.pinInput,
                    { borderColor: colors.border, color: colors.textPrimary },
                  ]}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => void handlePinUnlock()}
                  style={[styles.secondaryBtn, { borderColor: colors.accent }]}
                >
                  <Text style={[styles.secondaryBtnText, { color: colors.accent }]}>
                    Unlock with PIN
                  </Text>
                </Pressable>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowPinFallback(true)}
                style={styles.linkBtn}
              >
                <Text style={[typography.caption, { color: colors.accent, fontWeight: '700' }]}>
                  Use PIN / Password instead
                </Text>
              </Pressable>
            )}

            <Pressable
              accessibilityRole="button"
              onPress={() => void signOut()}
              style={styles.linkBtn}
            >
              <Text style={[typography.caption, { color: colors.dangerText, fontWeight: '700' }]}>
                Sign Out
              </Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  overlayRoot: {
    zIndex: 90,
  },
  safe: {
    flex: 1,
    paddingHorizontal: spacing.lg,
  },
  centerWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: radii.lg + 4,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm + 2,
    shadowColor: '#0F1B33',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
    elevation: 10,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    marginTop: 4,
    textAlign: 'center',
  },
  subtitle: {
    textAlign: 'center',
    lineHeight: 18,
  },
  errorBox: {
    width: '100%',
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  primaryBtn: {
    width: '100%',
    minHeight: 48,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  pinBox: {
    width: '100%',
    gap: spacing.sm,
    marginTop: 4,
  },
  pinInput: {
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
    fontSize: 15,
  },
  secondaryBtn: {
    width: '100%',
    minHeight: 44,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  linkBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
});
