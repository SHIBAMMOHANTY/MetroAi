import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import React, { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { z } from 'zod';
import {
  checkBiometricSupport,
  loginWithBiometrics,
  loginWithCredentials,
  registerCommuterProfile,
  type BiometricCapabilities,
  type PublicUserProfile,
} from '../services/auth-service';
import { useThemeColors } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';

const AuthFormSchema = z.object({
  fullName: z.string().trim().max(80).optional(),
  contact: z.string().trim().min(3, 'Enter mobile number or email'),
  password: z.string().min(4, 'PIN or password must be at least 4 characters').max(64),
});

type AuthFormValues = z.infer<typeof AuthFormSchema>;

export function AuthModal({
  visible,
  initialMode,
  onSuccess,
  onClose,
}: {
  readonly visible: boolean;
  readonly initialMode: 'login' | 'register';
  readonly onSuccess: (profile: PublicUserProfile) => void;
  readonly onClose: () => void;
}) {
  const colors = useThemeColors();
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [enableBiometrics, setEnableBiometrics] = useState(true);
  const [bioCaps, setBioCaps] = useState<BiometricCapabilities | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AuthFormValues>({
    resolver: zodResolver(AuthFormSchema),
    defaultValues: { fullName: '', contact: '', password: '' },
  });

  useEffect(() => {
    setMode(initialMode);
    setStatusError(null);
    if (visible) {
      void checkBiometricSupport().then(setBioCaps);
    }
  }, [visible, initialMode]);

  const handleSubmitForm = async (values: AuthFormValues) => {
    setStatusError(null);
    setBusy(true);
    try {
      if (mode === 'register') {
        const name = (values.fullName ?? '').trim();
        if (name.length < 2) {
          setStatusError('Enter your full name to register.');
          return;
        }
        const profile = await registerCommuterProfile({
          fullName: name,
          contact: values.contact,
          password: values.password,
          enableBiometrics,
        });
        reset();
        onSuccess(profile);
        onClose();
      } else {
        const result = await loginWithCredentials({
          contact: values.contact,
          password: values.password,
        });
        if (!result.ok) {
          setStatusError(result.message);
          return;
        }
        reset();
        onSuccess(result.profile);
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleBiometricQuickLogin = async () => {
    setStatusError(null);
    setBusy(true);
    try {
      const result = await loginWithBiometrics();
      if (!result.ok) {
        setStatusError(result.message);
        return;
      }
      reset();
      onSuccess(result.profile);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView
        style={[styles.safe, { backgroundColor: colors.background }]}
        edges={['top', 'bottom']}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flex}
        >
          <View style={styles.headerRow}>
            <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={colors.textPrimary} />
            </Pressable>
            <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
              {mode === 'login' ? 'Sign In to MetroAI' : 'Create Commuter Profile'}
            </Text>
            <View style={{ width: layout.minTouchTarget }} />
          </View>

          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={[styles.segmented, { borderColor: colors.border }]}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setMode('login');
                  setStatusError(null);
                }}
                style={[
                  styles.segBtn,
                  mode === 'login' ? { backgroundColor: colors.accent } : undefined,
                ]}
              >
                <Text
                  style={[
                    styles.segText,
                    { color: mode === 'login' ? '#FFFFFF' : colors.textPrimary },
                  ]}
                >
                  Login
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setMode('register');
                  setStatusError(null);
                }}
                style={[
                  styles.segBtn,
                  mode === 'register' ? { backgroundColor: colors.accent } : undefined,
                ]}
              >
                <Text
                  style={[
                    styles.segText,
                    { color: mode === 'register' ? '#FFFFFF' : colors.textPrimary },
                  ]}
                >
                  Register
                </Text>
              </Pressable>
            </View>

            <View style={[styles.card, { borderColor: colors.border }]}>
              {mode === 'register' ? (
                <View style={styles.fieldGroup}>
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>
                    FULL NAME
                  </Text>
                  <Controller
                    control={control}
                    name="fullName"
                    render={({ field: { value, onChange } }) => (
                      <TextInput
                        placeholder="e.g. Shibam"
                        placeholderTextColor={colors.textSecondary}
                        value={value}
                        onChangeText={onChange}
                        style={[
                          styles.input,
                          { borderColor: colors.border, color: colors.textPrimary },
                        ]}
                      />
                    )}
                  />
                </View>
              ) : null}

              <View style={styles.fieldGroup}>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  EMAIL OR MOBILE NUMBER
                </Text>
                <Controller
                  control={control}
                  name="contact"
                  render={({ field: { value, onChange } }) => (
                    <TextInput
                      placeholder="name@example.com or 98XXXXXXXX"
                      placeholderTextColor={colors.textSecondary}
                      autoCapitalize="none"
                      keyboardType="email-address"
                      value={value}
                      onChangeText={onChange}
                      style={[
                        styles.input,
                        { borderColor: colors.border, color: colors.textPrimary },
                      ]}
                    />
                  )}
                />
                {errors.contact ? (
                  <Text style={[typography.caption, { color: colors.dangerText }]}>
                    {errors.contact.message}
                  </Text>
                ) : null}
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  PIN / PASSWORD
                </Text>
                <Controller
                  control={control}
                  name="password"
                  render={({ field: { value, onChange } }) => (
                    <TextInput
                      placeholder="Minimum 4 characters"
                      placeholderTextColor={colors.textSecondary}
                      secureTextEntry
                      value={value}
                      onChangeText={onChange}
                      style={[
                        styles.input,
                        { borderColor: colors.border, color: colors.textPrimary },
                      ]}
                    />
                  )}
                />
                {errors.password ? (
                  <Text style={[typography.caption, { color: colors.dangerText }]}>
                    {errors.password.message}
                  </Text>
                ) : null}
              </View>

              {mode === 'register' ? (
                <View style={styles.bioSwitchRow}>
                  <View style={styles.bioSwitchText}>
                    <Text style={[styles.bioTitle, { color: colors.textPrimary }]}>
                      Enable {bioCaps?.label ?? 'Face ID & Fingerprint'}
                    </Text>
                    <Text style={[typography.caption, { color: colors.textSecondary }]}>
                      {bioCaps?.supported && bioCaps.enrolled
                        ? 'Hardware biometric sensor ready on this phone'
                        : 'Enroll Face ID or Fingerprint in phone settings to enable'}
                    </Text>
                  </View>
                  <Switch
                    value={enableBiometrics}
                    onValueChange={setEnableBiometrics}
                    trackColor={{ false: '#CBD5E1', true: colors.accent }}
                  />
                </View>
              ) : null}

              {statusError ? (
                <View style={[styles.errorBox, { backgroundColor: colors.dangerBg }]}>
                  <Text style={[typography.caption, { color: colors.dangerText }]}>
                    {statusError}
                  </Text>
                </View>
              ) : null}

              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => void handleSubmit(handleSubmitForm)()}
                style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
              >
                <Text style={styles.primaryBtnText}>
                  {busy
                    ? 'Securing...'
                    : mode === 'login'
                      ? 'Login with Credentials'
                      : 'Create Account'}
                </Text>
              </Pressable>

              {mode === 'login' ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => void handleBiometricQuickLogin()}
                  style={[styles.bioLoginBtn, { borderColor: colors.accent }]}
                >
                  <Ionicons
                    name={bioCaps?.hasFace ? 'scan-outline' : 'finger-print'}
                    size={20}
                    color={colors.accent}
                  />
                  <Text style={[styles.bioLoginText, { color: colors.accent }]}>
                    Unlock with {bioCaps?.label ?? 'Face ID / Fingerprint'}
                  </Text>
                </Pressable>
              ) : null}
            </View>

            <View style={[styles.privacyNote, { borderColor: colors.border }]}>
              <Ionicons name="shield-checkmark-outline" size={16} color={colors.verifiedText} />
              <Text style={[typography.caption, { color: colors.textSecondary, flex: 1 }]}>
                Credentials stay encrypted inside device Secure Store (`expo-secure-store`) with
                native OS biometric verification. No plaintext PINs or passwords are logged.
              </Text>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  closeBtn: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  body: {
    padding: spacing.md,
    gap: spacing.md,
  },
  segmented: {
    flexDirection: 'row',
    borderRadius: radii.pill,
    borderWidth: 1,
    padding: 4,
    backgroundColor: 'rgba(255,255,255,0.72)',
    gap: 4,
  },
  segBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segText: {
    fontSize: 14,
    fontWeight: '700',
  },
  card: {
    borderRadius: radii.lg,
    borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.88)',
    padding: spacing.md,
    gap: spacing.md,
  },
  fieldGroup: {
    gap: 6,
  },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    fontSize: 15,
    fontWeight: '600',
    backgroundColor: '#FFFFFF',
  },
  bioSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  bioSwitchText: {
    flex: 1,
    gap: 2,
  },
  bioTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  errorBox: {
    padding: spacing.sm,
    borderRadius: radii.md,
  },
  primaryBtn: {
    minHeight: 48,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  bioLoginBtn: {
    minHeight: 48,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    backgroundColor: '#EFF6FF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  bioLoginText: {
    fontSize: 14,
    fontWeight: '800',
  },
  privacyNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: radii.md,
    borderWidth: 1,
    padding: spacing.sm + 2,
    backgroundColor: 'rgba(255,255,255,0.68)',
  },
});
