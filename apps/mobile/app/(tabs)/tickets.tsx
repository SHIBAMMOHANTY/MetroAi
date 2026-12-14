import { Ionicons } from '@expo/vector-icons';
import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GlassCard } from '../../src/components/GlassCard';
import { ProvenanceBadge } from '../../src/components/ProvenanceBadge';
import { useCityCatalog } from '../../src/features/cities/useCityCatalog';
import { useTicketingCapabilities } from '../../src/features/ticketing/useTicketingCapabilities';
import { useResponsiveLayout } from '../../src/hooks/useResponsiveLayout';
import { useTranslation } from '../../src/hooks/useTranslation';
import { useSessionStore } from '../../src/state/session-store';
import { useThemeColors } from '../../src/theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../../src/theme/tokens';

type TicketTab = 'wallet' | 'passes' | 'rules';

export default function TicketsScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const { t } = useTranslation();
  const metrics = useResponsiveLayout();
  const backdropRef = useRef<ComponentRef<typeof View> | null>(null);
  const fullScreenFrame = {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    width: metrics.width,
    height: metrics.height,
  };

  const { cities } = useCityCatalog();
  const selectedCityCode = useSessionStore((s) => s.selectedCityCode);
  const ticketingQuery = useTicketingCapabilities(selectedCityCode);
  const savedRoutes = useSessionStore((s) => s.savedRoutes);
  const activeJourneyOption = useSessionStore((s) => s.activeJourneyOption);
  const authUser = useSessionStore((s) => s.authUser);
  const selectRouteOption = useSessionStore((s) => s.selectRouteOption);
  const startJourney = useSessionStore((s) => s.startJourney);

  const [tab, setTab] = useState<TicketTab>('wallet');
  const activeCity = cities.find((c) => c.cityCode === selectedCityCode);
  const cityDisplay = activeCity?.displayName ?? selectedCityCode.toUpperCase();

  const previewRoute = activeJourneyOption ?? savedRoutes[0] ?? null;
  const previewFrom = previewRoute?.legs[0]?.fromStationName ?? 'Select Origin';
  const previewTo =
    previewRoute?.legs[previewRoute.legs.length - 1]?.toStationName ?? 'Select Destination';

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <BlurTargetView ref={backdropRef} style={fullScreenFrame}>
        <LinearGradient
          colors={[colors.backgroundSoft, colors.background, colors.backgroundSoft]}
          style={fullScreenFrame}
        />
      </BlurTargetView>

      <SafeAreaView
        style={[
          styles.safeArea,
          { paddingHorizontal: metrics.horizontalPadding, gap: metrics.sectionGap },
        ]}
        edges={['top', 'left', 'right']}
      >
        <View style={styles.headerRow}>
          <View style={styles.headerTextCol}>
            <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
              {t('tabTickets')}
            </Text>
            <Text numberOfLines={1} style={[typography.caption, { color: colors.textSecondary }]}>
              {cityDisplay} · Official AFC & Smart Card Hub
            </Text>
          </View>
          <View style={[styles.cityBadge, { backgroundColor: colors.accentSoft }]}>
            <Ionicons name="ticket" size={14} color={colors.accent} />
            <Text style={[styles.cityBadgeText, { color: colors.accent }]}>
              {selectedCityCode.toUpperCase()}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.segmentedTrack,
            { borderColor: colors.border, backgroundColor: colors.chipSurface },
          ]}
        >
          {(
            [
              { id: 'wallet', label: 'QR Wallet' },
              { id: 'passes', label: 'NCMC & Passes' },
              { id: 'rules', label: 'Access Guide' },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                onPress={() => setTab(item.id)}
                style={[
                  styles.segmentedBtn,
                  active ? { backgroundColor: colors.surface } : undefined,
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.segmentedText,
                    {
                      color: active ? colors.accent : colors.textSecondary,
                      fontSize: metrics.isCompactWidth ? 12 : 13,
                    },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: metrics.tabBarClearance }]}
          showsVerticalScrollIndicator={false}
        >
          {tab === 'wallet' ? (
            <>
              {/* EXECUTIVE TICKET PASS CARD WITH PERFORATION NOTCHES */}
              <View
                style={[
                  styles.ticketPassShell,
                  { borderColor: colors.border, backgroundColor: colors.surface },
                ]}
              >
                <LinearGradient
                  colors={['#0B1E59', '#1D4ED8']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.ticketHeaderBand}
                >
                  <View style={styles.ticketBandTop}>
                    <View>
                      <Text style={styles.ticketKicker}>{cityDisplay.toUpperCase()} METRO</Text>
                      <Text style={styles.ticketHeaderTitle}>Digital QR Gate Pass</Text>
                    </View>
                    <View style={styles.statusChipHeader}>
                      <Text style={styles.statusChipHeaderText}>UNVERIFIED</Text>
                    </View>
                  </View>

                  <View style={styles.ticketRouteStrip}>
                    <View style={styles.ticketEndpoint}>
                      <Text style={styles.endpointLabel}>FROM</Text>
                      <Text numberOfLines={1} style={styles.endpointStation}>
                        {previewFrom}
                      </Text>
                    </View>
                    <Ionicons name="arrow-forward" size={16} color="#93C5FD" />
                    <View style={[styles.ticketEndpoint, { alignItems: 'flex-end' }]}>
                      <Text style={styles.endpointLabel}>TO</Text>
                      <Text numberOfLines={1} style={styles.endpointStation}>
                        {previewTo}
                      </Text>
                    </View>
                  </View>
                </LinearGradient>

                <View style={styles.perforationRow}>
                  <View style={[styles.notchLeft, { backgroundColor: colors.background }]} />
                  <View style={styles.dashedSeparator} />
                  <View style={[styles.notchRight, { backgroundColor: colors.background }]} />
                </View>

                <View style={styles.ticketStubBody}>
                  <View style={styles.qrNoticeRow}>
                    <View style={[styles.qrFrame, { borderColor: colors.border }]}>
                      <Ionicons name="qr-code-outline" size={38} color={colors.textSecondary} />
                    </View>
                    <View style={styles.qrNoticeText}>
                      <View style={styles.stubBadgeRow}>
                        <Text style={[styles.stubTitle, { color: colors.textPrimary }]}>
                          No active operator QR
                        </Text>
                        <ProvenanceBadge
                          provenance={{
                            confidence: 'unavailable',
                            source: 'operator_feed',
                            sourceId: `${selectedCityCode}:afc-qr`,
                            observedAt: new Date().toISOString(),
                          }}
                        />
                      </View>
                      <Text style={[typography.caption, { color: colors.textSecondary }]}>
                        Valid AFC QR codes appear strictly after verified operator payment
                        confirmation. MetroAI never displays fake tickets.
                      </Text>
                    </View>
                  </View>

                  <View style={styles.walletActions}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => router.push('/(tabs)/plan')}
                      style={[styles.primaryActionBtn, { backgroundColor: colors.accent }]}
                    >
                      <Ionicons name="map-outline" size={16} color="#FFFFFF" />
                      <Text style={styles.primaryActionText}>Plan Journey</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => router.push('/(tabs)/safety')}
                      style={[styles.secondaryActionBtn, { borderColor: colors.border }]}
                    >
                      <Ionicons
                        name={authUser ? 'person-circle-outline' : 'log-in-outline'}
                        size={16}
                        color={colors.textPrimary}
                      />
                      <Text
                        numberOfLines={1}
                        style={[styles.secondaryActionText, { color: colors.textPrimary }]}
                      >
                        {authUser ? authUser.fullName.split(' ')[0] : 'Sign In'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>

              {savedRoutes.length > 0 ? (
                <GlassCard blurTarget={backdropRef} contentStyle={styles.sectionCardInner}>
                  <View style={styles.sectionTop}>
                    <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                      Quick Commute Routes ({savedRoutes.length})
                    </Text>
                    <Text style={[typography.caption, { color: colors.textSecondary }]}>
                      Tap to inspect
                    </Text>
                  </View>
                  {savedRoutes.slice(0, 4).map((route) => {
                    const first = route.legs[0];
                    const last = route.legs[route.legs.length - 1];
                    return (
                      <View
                        key={route.routeId}
                        style={[styles.savedRow, { borderColor: colors.border }]}
                      >
                        <Pressable
                          accessibilityRole="button"
                          style={styles.savedRowMain}
                          onPress={() => {
                            selectRouteOption(route);
                            router.push('/route-details');
                          }}
                        >
                          <Text
                            numberOfLines={1}
                            style={[styles.savedTitle, { color: colors.textPrimary }]}
                          >
                            {first?.fromStationName ?? ''} → {last?.toStationName ?? ''}
                          </Text>
                          <Text style={[typography.caption, { color: colors.textSecondary }]}>
                            {route.totalEstimatedMinutes} min · {route.interchangeCount} changes
                          </Text>
                        </Pressable>

                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            startJourney(route);
                            router.push('/(tabs)/journey');
                          }}
                          style={[styles.rideChip, { backgroundColor: colors.accentSoft }]}
                        >
                          <Text style={[styles.rideChipText, { color: colors.accent }]}>Track</Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </GlassCard>
              ) : null}
            </>
          ) : null}

          {tab === 'passes' ? (
            <View style={styles.sectionStack}>
              <GlassCard blurTarget={backdropRef} contentStyle={styles.sectionCardInner}>
                <View style={styles.channelHeaderRow}>
                  <View style={styles.channelTitleCol}>
                    <Text style={[typography.heading, { color: colors.textPrimary }]}>
                      Official QR & ONDC Channels
                    </Text>
                    <Text style={[typography.caption, { color: colors.textSecondary }]}>
                      {ticketingQuery.data
                        ? `${ticketingQuery.data.ondcDomain} v${ticketingQuery.data.ondcCoreVersion} · ${
                            ticketingQuery.data.subscriberConfigured
                              ? 'Subscriber Configured'
                              : 'Credentials Required for Direct QR'
                          }`
                        : `Inspecting ${cityDisplay} official metro ticketing channels...`}
                    </Text>
                  </View>
                  <Ionicons name="shield-checkmark" size={18} color={colors.accent} />
                </View>
                {ticketingQuery.data?.channels.map((ch) => {
                  const statusTone =
                    ch.status === 'available'
                      ? { bg: '#DCFCE7', fg: '#15803D', label: 'Available' }
                      : ch.status === 'credentials_required'
                        ? { bg: '#FEF3C7', fg: '#B45309', label: 'Setup Required' }
                        : ch.status === 'planned'
                          ? { bg: '#E0F2FE', fg: '#0369A1', label: 'Planned' }
                          : { bg: '#F1F5F9', fg: '#475569', label: 'Unavailable' };
                  return (
                    <View key={ch.id} style={[styles.channelRow, { borderColor: colors.border }]}>
                      <View style={styles.channelTopRow}>
                        <Text
                          numberOfLines={1}
                          style={[
                            typography.caption,
                            { color: colors.textPrimary, fontWeight: '700', flex: 1 },
                          ]}
                        >
                          {ch.label}
                        </Text>
                        <View style={[styles.channelBadge, { backgroundColor: statusTone.bg }]}>
                          <Text style={[styles.channelBadgeText, { color: statusTone.fg }]}>
                            {statusTone.label}
                          </Text>
                        </View>
                      </View>
                      <Text style={[typography.caption, { color: colors.textSecondary }]}>
                        {ch.summary}
                      </Text>
                    </View>
                  );
                })}
              </GlassCard>
              <GlassCard blurTarget={backdropRef} contentStyle={styles.sectionCardInner}>
                <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                  NCMC & Metro Smart Cards
                </Text>
                <View style={styles.infoRow}>
                  <View style={[styles.infoIconCircle, { backgroundColor: colors.accentSoft }]}>
                    <Ionicons name="card-outline" size={18} color={colors.accent} />
                  </View>
                  <View style={styles.infoTextCol}>
                    <Text style={[styles.infoTitle, { color: colors.textPrimary }]}>
                      RuPay National Common Mobility Card
                    </Text>
                    <Text style={[typography.caption, { color: colors.textSecondary }]}>
                      Supported across Delhi, Mumbai, Bengaluru, Chennai, and Kochi AFC gates. Keep
                      minimum balance topped up via your issuing bank before peak hours.
                    </Text>
                  </View>
                </View>

                <View style={styles.infoRow}>
                  <View style={[styles.infoIconCircle, { backgroundColor: colors.verifiedBg }]}>
                    <Ionicons
                      name="shield-checkmark-outline"
                      size={18}
                      color={colors.verifiedText}
                    />
                  </View>
                  <View style={styles.infoTextCol}>
                    <Text style={[styles.infoTitle, { color: colors.textPrimary }]}>
                      Official Operator Portals Only
                    </Text>
                    <Text style={[typography.caption, { color: colors.textSecondary }]}>
                      Purchase QR passes exclusively from authorized metro apps or station counters
                      until live provider checkout is connected for {cityDisplay}.
                    </Text>
                  </View>
                </View>
              </GlassCard>
            </View>
          ) : null}

          {tab === 'rules' ? (
            <GlassCard blurTarget={backdropRef} contentStyle={styles.sectionCardInner}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                Station Access & Commuter Rules
              </Text>
              <View style={styles.infoRow}>
                <View style={[styles.infoIconCircle, { backgroundColor: '#FCE7F3' }]}>
                  <Ionicons name="woman" size={18} color="#9D174D" />
                </View>
                <View style={styles.infoTextCol}>
                  <Text style={[styles.infoTitle, { color: colors.textPrimary }]}>
                    Coach 1 · Ladies Reserved Coach
                  </Text>
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>
                    The first carriage in the direction of train movement is reserved for women
                    passengers across operational Indian metro networks.
                  </Text>
                </View>
              </View>

              <View style={styles.infoRow}>
                <View style={[styles.infoIconCircle, { backgroundColor: colors.accentSoft }]}>
                  <Ionicons name="accessibility" size={18} color={colors.accent} />
                </View>
                <View style={styles.infoTextCol}>
                  <Text style={[styles.infoTitle, { color: colors.textPrimary }]}>
                    Step-Free Lifts & Concourse Assistance
                  </Text>
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>
                    Turn on Step-free in Plan Journey to filter elevator-equipped stations and
                    concourse routes.
                  </Text>
                </View>
              </View>

              <View style={styles.infoRow}>
                <View style={[styles.infoIconCircle, { backgroundColor: colors.estimatedBg }]}>
                  <Ionicons name="time-outline" size={18} color={colors.estimatedText} />
                </View>
                <View style={styles.infoTextCol}>
                  <Text style={[styles.infoTitle, { color: colors.textPrimary }]}>
                    Last Train Interchange Buffers
                  </Text>
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>
                    Always arrive 10–15 minutes before last connecting train departure at major
                    interchanges.
                  </Text>
                </View>
              </View>
            </GlassCard>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionStack: {
    gap: 14,
  },
  channelHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  channelTitleCol: {
    flex: 1,
    gap: 2,
  },
  channelRow: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 4,
  },
  channelTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  channelBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  channelBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  root: { flex: 1 },
  safeArea: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
  },
  cityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  cityBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  segmentedTrack: {
    flexDirection: 'row',
    borderRadius: radii.pill,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  segmentedBtn: {
    flex: 1,
    flexBasis: 0,
    minHeight: 38,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  segmentedText: {
    fontWeight: '700',
  },
  scroll: { flex: 1 },
  scrollContent: {
    gap: spacing.md,
  },
  ticketPassShell: {
    borderRadius: radii.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  ticketHeaderBand: {
    padding: spacing.md,
    gap: spacing.md,
  },
  ticketBandTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  ticketKicker: {
    color: '#93C5FD',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  ticketHeaderTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    marginTop: 2,
  },
  statusChipHeader: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: radii.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  statusChipHeaderText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  ticketRouteStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm,
  },
  ticketEndpoint: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  endpointLabel: {
    color: '#93C5FD',
    fontSize: 10,
    fontWeight: '700',
  },
  endpointStation: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  perforationRow: {
    height: 16,
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  notchLeft: {
    width: 16,
    height: 16,
    borderRadius: 8,
    marginLeft: -8,
  },
  dashedSeparator: {
    flex: 1,
    height: 1,
    borderBottomWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    marginHorizontal: 6,
  },
  notchRight: {
    width: 16,
    height: 16,
    borderRadius: 8,
    marginRight: -8,
  },
  ticketStubBody: {
    padding: spacing.md,
    paddingTop: spacing.xs,
    gap: spacing.md,
  },
  qrNoticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  qrFrame: {
    width: 68,
    height: 68,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrNoticeText: {
    flex: 1,
    gap: 4,
  },
  stubBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  stubTitle: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  walletActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  primaryActionBtn: {
    flex: 1,
    flexBasis: 0,
    minHeight: layout.minTouchTarget,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryActionText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  secondaryActionBtn: {
    flex: 1,
    flexBasis: 0,
    minHeight: layout.minTouchTarget,
    borderRadius: radii.pill,
    borderWidth: 1,
    backgroundColor: '#F8FAFC',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryActionText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  sectionCardInner: {
    padding: spacing.md,
    gap: spacing.sm + 2,
  },
  sectionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: '800',
  },
  savedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.md,
    backgroundColor: 'rgba(255,255,255,0.75)',
    padding: spacing.sm + 2,
  },
  savedRowMain: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  savedTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  rideChip: {
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  rideChipText: {
    fontSize: 12,
    fontWeight: '800',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm + 2,
  },
  infoIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoTextCol: {
    flex: 1,
    gap: 2,
  },
  infoTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
});
