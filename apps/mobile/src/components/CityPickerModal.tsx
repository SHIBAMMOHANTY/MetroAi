import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useCityCatalog } from '../features/cities/useCityCatalog';
import { filterCitiesByQuery, type CityTileSpec } from '../features/onboarding/city-catalog';
import { CityLandmarkArt } from '../features/onboarding/CityLandmarkArt';
import { useTranslation } from '../hooks/useTranslation';
import { useSessionStore } from '../state/session-store';
import { useThemeColors } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';

export function CityPickerModal({
  visible,
  onClose,
}: {
  readonly visible: boolean;
  readonly onClose: () => void;
}) {
  const colors = useThemeColors();
  const { t } = useTranslation();
  const selectedCityCode = useSessionStore((s) => s.selectedCityCode);
  const setSelectedCityCode = useSessionStore((s) => s.setSelectedCityCode);
  const { cities } = useCityCatalog();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => filterCitiesByQuery(cities, query), [cities, query]);

  const renderTile = ({ item }: { item: CityTileSpec }) => {
    const selected = item.cityCode === selectedCityCode;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        onPress={() => {
          setSelectedCityCode(item.cityCode);
          onClose();
        }}
        style={[
          styles.tile,
          {
            backgroundColor: selected ? colors.accentSoft : colors.surfaceElevated,
            borderColor: selected ? colors.accent : `${item.accentColor}55`,
            borderWidth: selected ? 2 : 1.5,
          },
        ]}
      >
        <View style={[styles.iconBox, { backgroundColor: item.tileTint }]}>
          <CityLandmarkArt cityCode={item.cityCode} size={36} />
        </View>
        <Text
          numberOfLines={1}
          style={[styles.cityLabel, { color: selected ? colors.accent : colors.textPrimary }]}
        >
          {item.displayName}
        </Text>
      </Pressable>
    );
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
              {t('onboardingCityTitle')}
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

          <TextInput
            accessibilityLabel={t('onboardingCitySearchPlaceholder')}
            placeholder={t('onboardingCitySearchPlaceholder')}
            placeholderTextColor={colors.textSecondary}
            value={query}
            onChangeText={setQuery}
            style={[
              styles.input,
              {
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
                color: colors.textPrimary,
                minHeight: layout.minTouchTarget,
              },
            ]}
          />

          <FlatList
            data={filtered}
            keyExtractor={(item) => item.cityCode}
            numColumns={3}
            columnWrapperStyle={styles.row}
            contentContainerStyle={styles.list}
            renderItem={renderTile}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 21, 41, 0.44)',
    justifyContent: 'center',
    padding: spacing.md,
  },
  sheet: {
    maxHeight: '80%',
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
  input: {
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    fontSize: 14,
  },
  list: {
    gap: 8,
  },
  row: {
    gap: 8,
  },
  tile: {
    flex: 1,
    maxWidth: '31.5%',
    borderRadius: radii.md,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 6,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cityLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    textAlign: 'center',
  },
});
