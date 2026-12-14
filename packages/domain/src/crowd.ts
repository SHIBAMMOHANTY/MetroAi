import { isProvenanceStale, type ProvenanceMetadata } from './provenance.js';

export type CrowdLevel = 'low' | 'moderate' | 'high' | 'very_high' | 'unavailable';

export interface CrowdEstimate {
  readonly level: CrowdLevel;
  readonly isOfficialOperatorFeed: boolean;
  readonly provenance: ProvenanceMetadata;
}

/**
 * Crowd data may only be presented as official occupancy when sourced directly
 * from an authorized operator feed and still fresh.
 */
export function getCrowdPresentationLabel(
  estimate: CrowdEstimate,
  nowMs: number = Date.now(),
): 'official_occupancy' | 'estimated_crowd' | 'stale_estimate' | 'unavailable' {
  if (estimate.level === 'unavailable' || estimate.provenance.confidence === 'unavailable') {
    return 'unavailable';
  }

  if (isProvenanceStale(estimate.provenance, nowMs)) {
    return 'stale_estimate';
  }

  if (
    estimate.isOfficialOperatorFeed &&
    estimate.provenance.source === 'operator_feed' &&
    estimate.provenance.confidence === 'verified'
  ) {
    return 'official_occupancy';
  }

  return 'estimated_crowd';
}
