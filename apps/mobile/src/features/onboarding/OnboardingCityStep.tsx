import { Ionicons } from '@expo/vector-icons';
import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GlassCard } from '../../components/GlassCard';
import { useTranslation } from '../../hooks/useTranslation';
import { detectCurrentMetroCity } from '../../services/permissions-adapter';
import { useIsDarkMode, useThemeColors } from '../../theme/ThemeProvider';
import { radii, spacing, typography } from '../../theme/tokens';
import { useCityCatalog } from '../cities/useCityCatalog';
import { filterCitiesByQuery, type CityTileSpec } from './city-catalog';
import { CityLandmarkArt } from './CityLandmarkArt';
import { OnboardingPagination, OnboardingTopBar, PrimaryPillButton } from './OnboardingChrome';

export function OnboardingCityStep({
  selectedCityCode,
  onSelectCity,
  onBack,
  onSkip,
  onNext,
}: {
  readonly selectedCityCode: string;
  readonly onSelectCity: (cityCode: string, manual?: boolean) => void;
  readonly onBack: () => void;
  readonly onSkip: () => void;
  readonly onNext: () => void;
}) {
  const colors = useThemeColors();
  const isDark = useIsDarkMode();
  const { locale, t } = useTranslation();
  const { cities } = useCityCatalog();
  const { width, height } = useWindowDimensions();
  const numColumns = width >= 350 ? 4 : 3;
  const [searchQuery, setSearchQuery] = useState('');
  const [detectState, setDetectState] = useState<
    'idle' | 'detecting' | 'detected' | 'outside' | 'denied'
  >('idle');
  const backdropRef = useRef<ComponentRef<typeof View> | null>(null);
  const fullScreenFrame = { position: 'absolute' as const, top: 0, left: 0, width, height };

  const runAutoDetect = async (requestIfNeeded: boolean) => {
    setDetectState('detecting');
    const result = await detectCurrentMetroCity({ requestIfNeeded, cities });
    if (result.status === 'detected') {
      onSelectCity(result.cityCode, false);
      setDetectState('detected');
      return;
    }
    if (result.status === 'outside_coverage') {
      setDetectState('outside');
      return;
    }
    setDetectState(requestIfNeeded ? 'denied' : 'idle');
  };

  useEffect(() => {
    // Automatically choose the nearest city when foreground permission is already granted.
    void runAutoDetect(false);
  }, []);

  const filteredCities = useMemo(
    () => filterCitiesByQuery(cities, searchQuery),
    [cities, searchQuery],
  );

  const selectedCity = useMemo(
    () => cities.find((c) => c.cityCode === selectedCityCode),
    [cities, selectedCityCode],
  );

  const hasLocalLangSuggestion = Boolean(
    selectedCity && selectedCity.localLanguage !== 'en' && selectedCity.localLanguage !== locale,
  );

  const renderTile = ({ item }: { item: CityTileSpec }) => {
    const selected = item.cityCode === selectedCityCode;

    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        onPress={() => onSelectCity(item.cityCode)}
        style={[styles.tileWrapper, { maxWidth: numColumns === 4 ? '23.4%' : '31.5%' }]}
      >
        <GlassCard
          isInteractive
          blurTarget={backdropRef}
          style={[
            styles.tileOuter,
            selected
              ? { borderColor: colors.accent, borderWidth: 2, borderBottomWidth: 4 }
              : {
                  borderColor: isDark ? 'rgba(147, 197, 253, 0.24)' : 'rgba(255, 255, 255, 0.92)',
                  borderBottomColor: item.accentColor,
                  borderBottomWidth: 3.5,
                },
          ]}
          contentStyle={styles.tileInner}
        >
          <View style={[styles.artBox, { backgroundColor: item.tileTint }]}>
            <CityLandmarkArt cityCode={item.cityCode} size={44} />
            {selected ? (
              <View style={[styles.checkBadge, { backgroundColor: colors.accent }]}>
                <Ionicons name="checkmark" size={11} color="#FFFFFF" />
              </View>
            ) : null}
          </View>

          <Text
            numberOfLines={1}
            style={[styles.cityName, { color: selected ? colors.accent : colors.textPrimary }]}
          >
            {item.displayName}
          </Text>
        </GlassCard>
      </Pressable>
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.backgroundSoft }]}>
      <BlurTargetView ref={backdropRef} style={fullScreenFrame}>
        <LinearGradient
          colors={[colors.backgroundSoft, colors.background, colors.backgroundSoft]}
          style={fullScreenFrame}
        />
      </BlurTargetView>

      <SafeAreaView style={styles.safeArea}>
        <OnboardingTopBar
          onBack={onBack}
          onSkip={onSkip}
          blurTarget={backdropRef}
          localLangDot={hasLocalLangSuggestion}
        />

        <View style={styles.headerBlock}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {t('onboardingCityTitle')}
          </Text>
          <Text style={[typography.body, { color: colors.textSecondary, textAlign: 'center' }]}>
            {t('onboardingCitySubtitle')}
          </Text>
        </View>

        <GlassCard blurTarget={backdropRef} contentStyle={styles.searchRow}>
          <Ionicons name="search" size={18} color={colors.textSecondary} />
          <TextInput
            accessibilityLabel={t('onboardingCitySearchPlaceholder')}
            placeholder={t('onboardingCitySearchPlaceholder')}
            placeholderTextColor={colors.textSecondary}
            value={searchQuery}
            onChangeText={setSearchQuery}
            style={[styles.searchInput, { color: colors.textPrimary }]}
          />
          {searchQuery.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('closeLabel')}
              onPress={() => setSearchQuery('')}
              style={styles.clearBtn}
            >
              <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('onboardingCityAutoDetect')}
            hitSlop={6}
            onPress={() => void runAutoDetect(true)}
            style={({ pressed }) => [
              styles.locateCornerBtn,
              {
                backgroundColor: detectState === 'detected' ? colors.accent : colors.accentSoft,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            {detectState === 'detecting' ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <Ionicons
                name="locate"
                size={18}
                color={detectState === 'detected' ? colors.accentText : colors.accent}
              />
            )}
          </Pressable>
        </GlassCard>

        {detectState !== 'idle' ? (
          <View style={styles.detectStatusRow}>
            <Ionicons
              name={detectState === 'detected' ? 'checkmark-circle' : 'information-circle'}
              size={14}
              color={detectState === 'detected' ? colors.accent : colors.textSecondary}
            />
            <Text
              numberOfLines={1}
              style={[
                typography.caption,
                {
                  color: detectState === 'detected' ? colors.accent : colors.textSecondary,
                  flexShrink: 1,
                },
              ]}
            >
              {detectState === 'detecting'
                ? t('onboardingCityDetecting')
                : detectState === 'detected' && selectedCity
                  ? `${t('onboardingCityDetected')}: ${selectedCity.displayName}`
                  : detectState === 'outside'
                    ? t('onboardingCityOutside')
                    : t('onboardingCityDenied')}
            </Text>
          </View>
        ) : null}

        <FlatList
          key={`city-grid-${numColumns}`}
          style={styles.grid}
          data={filteredCities}
          keyExtractor={(item) => item.cityCode}
          numColumns={numColumns}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={styles.gridContent}
          showsVerticalScrollIndicator={false}
          renderItem={renderTile}
        />

        <View style={styles.footer}>
          <OnboardingPagination activeIndex={1} totalSteps={4} />
          <PrimaryPillButton
            label={t('onboardingNext')}
            showArrow
            arrowPlacement="inline"
            blurTarget={backdropRef}
            onPress={onNext}
          />
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    gap: spacing.sm + 2,
  },
  headerBlock: {
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.xs,
  },
  title: {
    fontSize: 25,
    fontWeight: '800',
    lineHeight: 30,
    textAlign: 'center',
    letterSpacing: -0.4,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.md,
    paddingRight: 5,
    minHeight: 48,
    gap: spacing.xs + 2,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 8,
  },
  clearBtn: {
    minWidth: 28,
    minHeight: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locateCornerBtn: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detectStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: spacing.xs,
  },
  grid: {
    flex: 1,
  },
  gridContent: {
    gap: 8,
    paddingVertical: 4,
  },
  gridRow: {
    gap: 8,
  },
  tileWrapper: {
    flex: 1,
  },
  tileOuter: {
    borderRadius: radii.md + 2,
  },
  tileInner: {
    paddingTop: 6,
    paddingBottom: 6,
    paddingHorizontal: 5,
    alignItems: 'center',
    gap: 5,
    justifyContent: 'center',
  },
  artBox: {
    width: '100%',
    height: 52,
    borderRadius: radii.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  checkBadge: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 17,
    height: 17,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  cityName: {
    fontSize: 10.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  footer: {
    gap: spacing.md,
  },
});
