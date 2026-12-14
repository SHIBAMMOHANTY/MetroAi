export type ConfidenceLevel = 'verified' | 'estimated' | 'user_confirmed' | 'unavailable';

export type DataSourceKind =
  | 'operator_feed'
  | 'static_schedule'
  | 'device_sensor'
  | 'user_input'
  | 'derived_model'
  | 'unavailable';

export interface ProvenanceMetadata {
  readonly confidence: ConfidenceLevel;
  readonly source: DataSourceKind;
  readonly sourceId: string;
  readonly observedAt: string;
  readonly expiresAt?: string | undefined;
  readonly staleAfterMs?: number | undefined;
  readonly notes?: string | undefined;
}

export interface SourcedValue<T> {
  readonly value: T | null;
  readonly provenance: ProvenanceMetadata;
}

/**
 * Evaluates whether a sourced fact is stale relative to a reference timestamp.
 * Uses `expiresAt` first, then `observedAt + staleAfterMs` if configured.
 */
export function isProvenanceStale(
  provenance: ProvenanceMetadata,
  nowMs: number = Date.now(),
): boolean {
  if (provenance.confidence === 'unavailable') {
    return true;
  }

  if (provenance.expiresAt !== undefined) {
    const expiresMs = Date.parse(provenance.expiresAt);
    if (!Number.isNaN(expiresMs) && nowMs >= expiresMs) {
      return true;
    }
  }

  if (provenance.staleAfterMs !== undefined) {
    const observedMs = Date.parse(provenance.observedAt);
    if (!Number.isNaN(observedMs) && nowMs - observedMs >= provenance.staleAfterMs) {
      return true;
    }
  }

  return false;
}

/**
 * Low-confidence or unavailable inferences must trigger passenger confirmation
 * rather than asserting exact train, platform, or indoor location.
 */
export function requiresPassengerConfirmation(
  provenance: ProvenanceMetadata,
  nowMs: number = Date.now(),
): boolean {
  if (provenance.confidence === 'verified' || provenance.confidence === 'user_confirmed') {
    return isProvenanceStale(provenance, nowMs);
  }
  return true;
}

export function createUnavailableValue<T>(
  sourceId: string,
  observedAt: string,
  notes?: string,
): SourcedValue<T> {
  const provenance: ProvenanceMetadata = {
    confidence: 'unavailable',
    source: 'unavailable',
    sourceId,
    observedAt,
    ...(notes !== undefined ? { notes } : {}),
  };

  return {
    value: null,
    provenance,
  };
}

export function createVerifiedValue<T>(
  value: T,
  source: Exclude<DataSourceKind, 'unavailable'>,
  sourceId: string,
  observedAt: string,
  staleAfterMs?: number,
): SourcedValue<T> {
  const provenance: ProvenanceMetadata = {
    confidence: 'verified',
    source,
    sourceId,
    observedAt,
    ...(staleAfterMs !== undefined ? { staleAfterMs } : {}),
  };

  return { value, provenance };
}

export function createEstimatedValue<T>(
  value: T,
  source: Exclude<DataSourceKind, 'unavailable'>,
  sourceId: string,
  observedAt: string,
  staleAfterMs?: number,
  notes?: string,
): SourcedValue<T> {
  const provenance: ProvenanceMetadata = {
    confidence: 'estimated',
    source,
    sourceId,
    observedAt,
    ...(staleAfterMs !== undefined ? { staleAfterMs } : {}),
    ...(notes !== undefined ? { notes } : {}),
  };

  return { value, provenance };
}
