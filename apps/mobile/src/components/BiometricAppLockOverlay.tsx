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
import { useIsDarkMode, useThemeColors } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { MetroAiLogoBadge } from './MetroAiLogo';

/**
 * Keeps the user's logged-in session intact across app closes while prompting
 * Face ID / Fingerprint immediately on launch when biometric lock is enabled.
 */
export function BiometricAppLockOverlay({ enabled }: { readonly enabled: boolean }) {
  const colors = useThemeColors();
  const isDark = useIsDarkMode();
  const authUser = useSessionStore((s) => s.authUser);
  const authLockPending = useSessionStore((s) => s.authLockPending);
  const unlockAuthSession = useSessionStore((s) => s.unlockAuthSession);
  const signOut = useSessionStore((s) => s.signOut);

  const [bioCaps, setBioCaps] = useState<BiometricCapabilities | null>(null);
  const [showPinFallback, setShowPinFallback] = useState(false);
  const [pinVisible, setPinVisible] = useState(false);
  const [pin, setPin] = useState('');
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [isHardError, setIsHardError] = useState(false);
  const [busy, setBusy] = useState(false);
  const autoPromptedRef = useRef(false);

  const isLocked = enabled && authUser !== null && authLockPending;

  const triggerBiometricPrompt = useCallback(async () => {
    setNoticeMsg(null);
    setIsHardError(false);
    setBusy(true);
    try {
      const caps = await checkBiometricSupport();
      setBioCaps(caps);
      if (!caps.supported || !caps.enrolled) {
        setShowPinFallback(true);
        setNoticeMsg('No Face ID or Fingerprint enrolled on device. Enter your PIN to unlock.');
        return;
      }
      const res = await loginWithBiometrics();
      if (res.ok) {
        unlockAuthSession();
        return;
      }
      const cancelled = res.message.toLowerCase().includes('paused');
      setIsHardError(!cancelled);
      setNoticeMsg(res.message);
    } finally {
      setBusy(false);
    }
  }, [unlockAuthSession]);

  useEffect(() => {
    if (!isLocked) {
      autoPromptedRef.current = false;
      setPin('');
      setNoticeMsg(null);
      setIsHardError(false);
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
      setIsHardError(true);
      setNoticeMsg('Enter your 4+ character PIN or password.');
      return;
    }
    setNoticeMsg(null);
    setIsHardError(false);
    setBusy(true);
    try {
      const res = await loginWithCredentials({
        contact: authUser.contact,
        password: pin,
      });
      if (!res.ok) {
        setIsHardError(true);
        setNoticeMsg(res.message);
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

  const firstName = authUser.fullName.trim().split(' ')[0] || 'Commuter';
  const initials = authUser.fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <View style={[StyleSheet.absoluteFill, styles.overlayRoot]}>
      <LinearGradient
        colors={isDark ? ['#09090B', '#111827', '#09090B'] : ['#F8FAFC', '#EFF4FB', '#F1F5F9']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.brandTopHeader}>
          <MetroAiLogoBadge size={42} />
          <View>
            <Text style={[styles.brandName, { color: colors.textPrimary }]}>MetroAI</Text>
            <Text style={[styles.brandSub, { color: colors.textSecondary }]}>
              Protected Commuter Session
            </Text>
          </View>
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.centerWrap}
        >
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            {/* AVATAR RING + VERIFIED BIOMETRIC BADGE */}
            <View style={styles.avatarStack}>
              <View
                style={[
                  styles.avatarCircle,
                  {
                    backgroundColor: isDark ? '#1E293B' : '#EFF6FF',
                    borderColor: isDark ? '#334155' : '#BFDBFE',
                  },
                ]}
              >
                <Text style={[styles.avatarInitials, { color: colors.accent }]}>
                  {initials || 'M'}
                </Text>
              </View>
              <View style={[styles.shieldCorner, { borderColor: colors.surface }]}>
                <Ionicons
                  name={bioCaps?.hasFace ? 'scan' : 'finger-print'}
                  size={13}
                  color="#FFFFFF"
                />
              </View>
            </View>

            <Text style={[styles.title, { color: colors.textPrimary }]}>
              Welcome back, {firstName}
            </Text>
            <View
              style={[
                styles.contactChip,
                { backgroundColor: colors.chipSurface, borderColor: colors.border },
              ]}
            >
              <Ionicons name="lock-closed" size={12} color={colors.textSecondary} />
              <Text numberOfLines={1} style={[styles.contactText, { color: colors.textSecondary }]}>
                {authUser.contact}
              </Text>
            </View>

            <Text style={[typography.caption, styles.subtitle, { color: colors.textSecondary }]}>
              Verify {bioCaps?.label ?? 'Face ID or Fingerprint'} to continue to your journeys and
              metro pass.
            </Text>

            {noticeMsg ? (
              <View
                style={[
                  styles.noticeBox,
                  {
                    backgroundColor: isHardError ? colors.dangerBg : isDark ? '#1E293B' : '#F1F5F9',
                    borderColor: isHardError ? '#FCA5A5' : colors.border,
                  },
                ]}
              >
                <Ionicons
                  name={isHardError ? 'alert-circle-outline' : 'information-circle-outline'}
                  size={15}
                  color={isHardError ? colors.dangerText : colors.textSecondary}
                />
                <Text
                  style={[
                    typography.caption,
                    {
                      color: isHardError ? colors.dangerText : colors.textSecondary,
                      flex: 1,
                    },
                  ]}
                >
                  {noticeMsg}
                </Text>
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => void triggerBiometricPrompt()}
              style={[styles.primaryBtn, { backgroundColor: isDark ? '#2563EB' : '#0F172A' }]}
            >
              <Ionicons
                name={bioCaps?.hasFace ? 'scan-outline' : 'finger-print'}
                size={19}
                color="#FFFFFF"
              />
              <Text style={styles.primaryBtnText}>
                {busy ? 'Verifying...' : `Unlock with ${bioCaps?.label ?? 'Face ID / Fingerprint'}`}
              </Text>
            </Pressable>

            {showPinFallback ? (
              <View style={styles.pinBox}>
                <View
                  style={[
                    styles.pinInputWrap,
                    { borderColor: colors.border, backgroundColor: colors.chipSurface },
                  ]}
                >
                  <TextInput
                    placeholder="Enter PIN or password"
                    placeholderTextColor={colors.textSecondary}
                    secureTextEntry={!pinVisible}
                    value={pin}
                    onChangeText={setPin}
                    style={[styles.pinInputField, { color: colors.textPrimary }]}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={pinVisible ? 'Hide PIN' : 'Show PIN'}
                    onPress={() => setPinVisible((v) => !v)}
                    hitSlop={8}
                  >
                    <Ionicons
                      name={pinVisible ? 'eye-off-outline' : 'eye-outline'}
                      size={18}
                      color={colors.textSecondary}
                    />
                  </Pressable>
                </View>

                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => void handlePinUnlock()}
                  style={[
                    styles.secondaryBtn,
                    { borderColor: colors.border, backgroundColor: colors.surface },
                  ]}
                >
                  <Text style={[styles.secondaryBtnText, { color: colors.textPrimary }]}>
                    Unlock with PIN
                  </Text>
                </Pressable>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowPinFallback(true)}
                style={[
                  styles.secondaryBtn,
                  { borderColor: colors.border, backgroundColor: colors.chipSurface },
                ]}
              >
                <Ionicons name="keypad-outline" size={16} color={colors.textPrimary} />
                <Text style={[styles.secondaryBtnText, { color: colors.textPrimary }]}>
                  Use PIN / Password
                </Text>
              </Pressable>
            )}

            <View style={styles.footerDivider} />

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
  brandTopHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingTop: spacing.lg,
  },
  brandName: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  brandSub: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  centerWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 384,
    borderRadius: 28,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg + 4,
    alignItems: 'center',
    gap: 11,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 6,
  },
  avatarStack: {
    position: 'relative',
    marginBottom: 2,
  },
  avatarCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontSize: 24,
    fontWeight: '800',
  },
  shieldCorner: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#16A34A',
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  contactChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  contactText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  subtitle: {
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 4,
  },
  noticeBox: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  primaryBtn: {
    width: '100%',
    minHeight: 50,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
  pinBox: {
    width: '100%',
    gap: spacing.sm,
    marginTop: 2,
  },
  pinInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 46,
    gap: 8,
  },
  pinInputField: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 8,
  },
  secondaryBtn: {
    width: '100%',
    minHeight: 46,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  footerDivider: {
    width: '100%',
    height: 1,
    backgroundColor: 'rgba(148,163,184,0.2)',
    marginTop: 4,
  },
  linkBtn: {
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
});
