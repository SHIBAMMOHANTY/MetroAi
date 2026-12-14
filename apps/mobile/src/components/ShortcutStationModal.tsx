import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { z } from 'zod';
import { useCityStations } from '../features/stations/useCityStations';
import { useSessionStore, type SavedStationShortcut } from '../state/session-store';
import { useThemeColors } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';

const ShortcutSchema = z.object({
  stationId: z.string().trim().min(1, 'Enter a station ID').max(80),
  label: z.string().trim().min(1).max(80),
});

export function ShortcutStationModal({
  visible,
  kind,
  current,
  onSave,
  onClear,
  onClose,
}: {
  readonly visible: boolean;
  readonly kind: 'home' | 'office';
  readonly current: SavedStationShortcut | null;
  readonly onSave: (shortcut: SavedStationShortcut) => void;
  readonly onClear: () => void;
  readonly onClose: () => void;
}) {
  const colors = useThemeColors();
  const cityCode = useSessionStore((s) => s.selectedCityCode);
  const [stationId, setStationId] = useState(current?.stationId ?? '');
  const [label, setLabel] = useState(current?.label ?? '');
  const [errorText, setErrorText] = useState<string | null>(null);
  const stationsQuery = useCityStations({
    cityCode,
    query: stationId,
    enabled: visible,
  });

  useEffect(() => {
    if (visible) {
      setStationId(current?.stationId ?? '');
      setLabel(current?.label ?? '');
      setErrorText(null);
    }
  }, [current, visible]);

  const handleSave = () => {
    const parsed = ShortcutSchema.safeParse({
      stationId,
      label: label.trim().length > 0 ? label : stationId,
    });
    if (!parsed.success) {
      setErrorText(parsed.error.issues[0]?.message ?? 'Invalid station ID');
      return;
    }
    onSave(parsed.data);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={() => undefined}
        >
          <View style={styles.header}>
            <Text style={[typography.heading, { color: colors.textPrimary }]}>
              {kind === 'home' ? 'Set Home Station' : 'Set Office Station'}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </Pressable>
          </View>

          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            Enter a verified station ID from your city dataset for one-tap commute planning.
          </Text>

          <TextInput
            accessibilityLabel="Station ID"
            placeholder="Station ID"
            placeholderTextColor={colors.textSecondary}
            value={stationId}
            onChangeText={setStationId}
            style={[
              styles.input,
              {
                borderColor: colors.border,
                backgroundColor: colors.surfaceElevated,
                color: colors.textPrimary,
              },
            ]}
          />

          <TextInput
            accessibilityLabel="Display label"
            placeholder="Display name (optional)"
            placeholderTextColor={colors.textSecondary}
            value={label}
            onChangeText={setLabel}
            style={[
              styles.input,
              {
                borderColor: colors.border,
                backgroundColor: colors.surfaceElevated,
                color: colors.textPrimary,
              },
            ]}
          />

          {stationsQuery.data && stationsQuery.data.length > 0 ? (
            <View style={styles.chipsRow}>
              {stationsQuery.data.slice(0, 4).map((st) => (
                <Pressable
                  key={st.stationId}
                  accessibilityRole="button"
                  onPress={() => {
                    setStationId(st.stationId);
                    setLabel(st.name);
                  }}
                  style={[
                    styles.stationChip,
                    { backgroundColor: colors.accentSoft, borderColor: colors.border },
                  ]}
                >
                  <Text style={[typography.caption, { color: colors.accent, fontWeight: '700' }]}>
                    {st.name}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {errorText ? (
            <Text style={[typography.caption, { color: colors.dangerText }]}>{errorText}</Text>
          ) : null}

          <View style={styles.actions}>
            {current ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  onClear();
                  onClose();
                }}
                style={[
                  styles.secondaryBtn,
                  { borderColor: colors.border, backgroundColor: colors.surfaceElevated },
                ]}
              >
                <Text style={[typography.caption, { color: colors.dangerText }]}>Clear</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={handleSave}
              style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
            >
              <Text style={[typography.caption, { color: colors.accentText, fontWeight: '700' }]}>
                Save Shortcut
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 21, 41, 0.42)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  sheet: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.md,
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  closeBtn: {
    minWidth: layout.minTouchTarget,
    minHeight: layout.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    minHeight: layout.minTouchTarget,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    fontSize: 15,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  stationChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  secondaryBtn: {
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
