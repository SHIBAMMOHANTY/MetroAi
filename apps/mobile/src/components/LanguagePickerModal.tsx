import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from '../hooks/useTranslation';
import { useThemeColors } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';

export function LanguagePickerModal({
  visible,
  onClose,
}: {
  readonly visible: boolean;
  readonly onClose: () => void;
}) {
  const colors = useThemeColors();
  const { locale, setLocale, locales, t } = useTranslation();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={() => undefined}
        >
          <View style={styles.header}>
            <Text style={[typography.heading, { color: colors.textPrimary }]}>
              {t('chooseLanguageTitle')}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('closeLabel')}
              onPress={onClose}
              style={[
                styles.closeBtn,
                { minWidth: layout.minTouchTarget, minHeight: layout.minTouchTarget },
              ]}
            >
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </Pressable>
          </View>

          <FlatList
            data={locales}
            keyExtractor={(item) => item.code}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => {
              const selected = item.code === locale;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setLocale(item.code);
                    onClose();
                  }}
                  style={[
                    styles.row,
                    {
                      backgroundColor: selected ? colors.accentSoft : colors.surfaceElevated,
                      borderColor: selected ? colors.accent : colors.border,
                      minHeight: layout.minTouchTarget,
                    },
                  ]}
                >
                  <View>
                    <Text
                      style={[typography.body, { color: colors.textPrimary, fontWeight: '600' }]}
                    >
                      {item.nativeLabel}
                    </Text>
                    <Text style={[typography.caption, { color: colors.textSecondary }]}>
                      {item.englishLabel}
                    </Text>
                  </View>
                  {selected ? (
                    <Ionicons name="checkmark-circle" size={22} color={colors.accent} />
                  ) : null}
                </Pressable>
              );
            }}
          />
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
    maxHeight: '75%',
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    gap: spacing.xs + 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
  },
});
