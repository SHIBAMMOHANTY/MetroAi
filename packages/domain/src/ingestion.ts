import type { CityCapabilities, CityConfig, StationSummary } from './transit.js';

export type FeedHealthStatus = 'healthy' | 'delayed' | 'stale' | 'failed' | 'disabled';

export type PermissionStatus =
  'open_license_verified' | 'attribution_required' | 'pending_approval' | 'denied' | 'unverified';

export interface DataSourceMetadata {
  readonly sourceId: string;
  readonly cityCode: string;
  readonly owner: string;
  readonly url: string;
  readonly format: 'gtfs_static' | 'gtfs_rt' | 'operator_api' | 'manual_survey';
  readonly license: string;
  readonly permissionStatus: PermissionStatus;
  readonly refreshIntervalMs: number;
  readonly coverage: string;
}

export interface ValidationDiffSummary {
  readonly added: number;
  readonly changed: number;
  readonly removed: number;
  readonly rejected: number;
  readonly unchanged: number;
}

export interface DatasetVersionRecord {
  readonly cityCode: string;
  readonly sourceId: string;
  readonly version: string;
  readonly checksumSha256: string;
  readonly importedAt: string;
  readonly recordCount: number;
  readonly validationStatus: 'passed' | 'failed';
  readonly validationErrors: readonly string[];
  readonly diff: ValidationDiffSummary;
  readonly stations: readonly StationSummary[];
}

export interface CanonicalLineSummary {
  readonly lineId: string;
  readonly operatorId: string;
  readonly publicCode: string;
  readonly name: string;
  readonly colorHex: string;
}

export interface CanonicalTransitSnapshot {
  readonly cityConfig: CityConfig;
  readonly lines: readonly CanonicalLineSummary[];
  readonly stations: readonly StationSummary[];
  readonly capabilities: CityCapabilities;
}

/**
 * Evaluates feed health based on permission status, validation result, and staleness SLA.
 */
export function evaluateFeedHealth(
  source: DataSourceMetadata,
  latestVersion: DatasetVersionRecord | null,
  nowMs: number = Date.now(),
): FeedHealthStatus {
  if (source.permissionStatus === 'denied' || source.permissionStatus === 'pending_approval') {
    return 'disabled';
  }
  if (!latestVersion) {
    return 'disabled';
  }
  if (latestVersion.validationStatus === 'failed') {
    return 'failed';
  }
  const importedMs = Date.parse(latestVersion.importedAt);
  if (Number.isNaN(importedMs)) {
    return 'failed';
  }
  const ageMs = Math.max(0, nowMs - importedMs);
  if (ageMs > source.refreshIntervalMs * 2) {
    return 'stale';
  }
  if (ageMs > source.refreshIntervalMs) {
    return 'delayed';
  }
  return 'healthy';
}
