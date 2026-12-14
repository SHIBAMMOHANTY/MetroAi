import { Ionicons } from '@expo/vector-icons';
import type { StationSummaryDto } from '@metroai/contracts';
import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { evaluateMetroServiceStatus, getLineBadgeStyle } from '../features/journey/route-helpers';
import { useStationSchedule } from '../features/stations/useStationSchedule';
import { useThemeColors } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { MetroOperatingStatusBanner } from './MetroOperatingStatusBanner';
import { ProvenanceBadge } from './ProvenanceBadge';
import { StateView } from './StateView';
import { StationGatesCard } from './StationGatesCard';

export function StationScheduleModal({
  visible,
  cityCode,
  station,
  onClose,
  onBoardFromHere,
  onGoToHere,
}: {
  readonly visible: boolean;
  readonly cityCode: string;
  readonly station: StationSummaryDto | null;
  readonly onClose: () => void;
  readonly onBoardFromHere?: (station: StationSummaryDto) => void;
  readonly onGoToHere?: (station: StationSummaryDto) => void;
}) {
  const colors = useThemeColors();
  const scheduleQuery = useStationSchedule(cityCode, visible && station ? station.stationId : null);

  if (!station) return null;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <SafeAreaView style={styles.sheetOuter} edges={['bottom']}>
          <View style={[styles.sheetCard, { backgroundColor: colors.background }]}>
            <View style={styles.sheetHeader}>
              <View style={styles.sheetTitleCol}>
                <Text style={[styles.kicker, { color: colors.accent }]}>
                  PLATFORM SCHEDULE & TIMETABLE
                </Text>
                <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={2}>
                  {station.name}
                </Text>
                <View style={styles.metaRow}>
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>
                    {station.stepFreeAccess ? '♿ Step-free lifts' : 'Stairs / Escalators'}
                  </Text>
                  {scheduleQuery.data?.currentClock ? (
                    <Text style={[typography.caption, { color: colors.accent, fontWeight: '700' }]}>
                      · Clock {scheduleQuery.data.currentClock}
                    </Text>
                  ) : null}
                </View>
              </View>

              <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeBtn}>
                <Ionicons name="close" size={20} color={colors.textPrimary} />
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
            >
              {scheduleQuery.isPending ? (
                <StateView
                  kind="loading"
                  title="Loading platform departures"
                  message="Checking station lines and headway windows."
                />
              ) : scheduleQuery.isError ? (
                <StateView
                  kind="error"
                  title="Schedule unavailable"
                  message={scheduleQuery.error.message}
                  actionLabel="Retry"
                  onAction={() => void scheduleQuery.refetch()}
                />
              ) : scheduleQuery.data ? (
                <>
                  <MetroOperatingStatusBanner
                    status={evaluateMetroServiceStatus({
                      firstTrainTime: scheduleQuery.data.platforms[0]?.firstTrainTime ?? '06:00',
                      lastTrainTime: scheduleQuery.data.platforms[0]?.lastTrainTime ?? '23:00',
                    })}
                  />

                  <View style={styles.provRow}>
                    <ProvenanceBadge provenance={scheduleQuery.data.provenance} />
                    <Text style={[typography.caption, { color: colors.textSecondary, flex: 1 }]}>
                      Schedule headway estimate (official live platform sensors not connected)
                    </Text>
                  </View>

                  {scheduleQuery.data.platforms.map((pf, idx) => {
                    const lineBadge = getLineBadgeStyle(
                      pf.lineId,
                      pf.lineName,
                      pf.lineColorHex ?? null,
                    );
                    return (
                      <View
                        key={`${pf.lineId}:${pf.towards}:${idx}`}
                        style={[
                          styles.platformCard,
                          { borderColor: colors.border, backgroundColor: colors.surface },
                        ]}
                      >
                        <View style={styles.pfTopRow}>
                          <View style={[styles.linePill, { backgroundColor: lineBadge.stripe }]}>
                            <Text style={styles.linePillText}>{lineBadge.label}</Text>
                          </View>
                          <View style={[styles.pfTag, { backgroundColor: colors.accentSoft }]}>
                            <Text style={[styles.pfTagText, { color: colors.accent }]}>
                              {pf.platformLabel}
                            </Text>
                          </View>
                        </View>

                        <Text style={[styles.towardsText, { color: colors.textPrimary }]}>
                          Towards {pf.towards}
                        </Text>

                        {pf.serviceActive && pf.upcomingMinutes.length > 0 ? (
                          <View style={styles.departuresRow}>
                            {pf.upcomingMinutes.map((mins, dIdx) => (
                              <View
                                key={`${mins}-${dIdx}`}
                                style={[
                                  styles.depChip,
                                  {
                                    backgroundColor:
                                      dIdx === 0 ? lineBadge.bg : 'rgba(241,245,249,0.9)',
                                    borderColor: dIdx === 0 ? lineBadge.stripe : colors.border,
                                  },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.depMinText,
                                    { color: dIdx === 0 ? lineBadge.text : colors.textPrimary },
                                  ]}
                                >
                                  In ~{mins} min
                                </Text>
                                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                                  {pf.upcomingTimes[dIdx] ?? ''}
                                </Text>
                              </View>
                            ))}
                          </View>
                        ) : (
                          <Text style={[typography.caption, { color: colors.dangerText }]}>
                            Outside operating window · First train {pf.firstTrainTime ?? '06:00'}
                          </Text>
                        )}

                        <Text style={[typography.caption, { color: colors.textSecondary }]}>
                          Every ~{pf.headwayMinutes} min · First {pf.firstTrainTime ?? '06:00'} ·
                          Last {pf.lastTrainTime ?? '23:00'}
                        </Text>
                      </View>
                    );
                  })}

                  <StationGatesCard stationName={station.name} gates={station.gates ?? []} />
                </>
              ) : null}
            </ScrollView>

            {onBoardFromHere || onGoToHere ? (
              <View style={[styles.actionsRow, { borderTopColor: colors.border }]}>
                {onBoardFromHere ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      onBoardFromHere(station);
                      onClose();
                    }}
                    style={[styles.actionBtn, { backgroundColor: colors.accent }]}
                  >
                    <Ionicons name="navigate-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.actionBtnPrimaryText}>Start Here</Text>
                  </Pressable>
                ) : null}
                {onGoToHere ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      onGoToHere(station);
                      onClose();
                    }}
                    style={[styles.actionBtn, { backgroundColor: colors.accentSoft }]}
                  >
                    <Ionicons name="flag-outline" size={16} color={colors.accent} />
                    <Text style={[styles.actionBtnSecondaryText, { color: colors.accent }]}>
                      Go Here
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheetOuter: {
    maxHeight: '86%',
  },
  sheetCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
    paddingTop: spacing.md,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  sheetTitleCol: {
    flex: 1,
    gap: 2,
  },
  kicker: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  closeBtn: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(148,163,184,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    gap: spacing.sm + 2,
  },
  provRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  platformCard: {
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: 8,
  },
  pfTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  linePill: {
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  linePillText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  pfTag: {
    borderRadius: radii.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  pfTagText: {
    fontSize: 11,
    fontWeight: '800',
  },
  towardsText: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  departuresRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  depChip: {
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minWidth: 84,
    gap: 1,
  },
  depMinText: {
    fontSize: 13,
    fontWeight: '800',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  actionBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionBtnPrimaryText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  actionBtnSecondaryText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
});
