import { Ionicons } from '@expo/vector-icons';
import type { StationGateDto } from '@metroai/contracts';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { radii, spacing } from '../theme/tokens';

export function StationGatesCard({
  stationName,
  gates,
}: {
  readonly stationName: string;
  readonly gates: readonly StationGateDto[];
}) {
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View>
          <Text style={styles.kicker}>ENTRY / EXIT GATES</Text>
          <Text style={styles.stationName} numberOfLines={1}>
            {stationName}
          </Text>
        </View>
        <View style={styles.exitIconRow}>
          <View style={styles.exitIconBox}>
            <Ionicons name="walk" size={16} color="#FFFFFF" />
          </View>
          <View style={styles.exitIconBox}>
            <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
          </View>
        </View>
      </View>

      {gates.length === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons name="information-circle-outline" size={16} color="#93C5FD" />
          <Text style={styles.emptyText}>
            Gate directory is pending operator verification for this station. Follow station
            Entry/Exit signage on concourse level.
          </Text>
        </View>
      ) : (
        <View style={styles.gateList}>
          {gates.map((gate, idx) => (
            <View
              key={gate.gateId}
              style={[styles.gateRow, idx < gates.length - 1 ? styles.gateRowDivider : undefined]}
            >
              <View style={styles.gateBadge}>
                <Text style={styles.gateBadgeText}>Gate {idx + 1}</Text>
              </View>
              <Text style={styles.gateLabel} numberOfLines={2}>
                {gate.label}
              </Text>
              {gate.stepFree ? (
                <View style={styles.accessBadge}>
                  <Ionicons name="accessibility" size={13} color="#0F2A7A" />
                </View>
              ) : null}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.lg,
    backgroundColor: '#13256B',
    padding: spacing.md,
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  kicker: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: '#93C5FD',
  },
  stationName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 2,
    maxWidth: 230,
  },
  exitIconRow: {
    flexDirection: 'row',
    gap: 4,
  },
  exitIconBox: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#15803D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: radii.md,
    padding: spacing.sm + 2,
  },
  emptyText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    color: '#DBEAFE',
  },
  gateList: {
    gap: 0,
  },
  gateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 10,
  },
  gateRowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.16)',
  },
  gateBadge: {
    backgroundColor: '#16A34A',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  gateBadgeText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  gateLabel: {
    flex: 1,
    color: '#F8FAFC',
    fontSize: 13.5,
    fontWeight: '600',
  },
  accessBadge: {
    width: 26,
    height: 26,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
