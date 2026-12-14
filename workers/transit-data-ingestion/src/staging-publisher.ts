import type { StagedGtfsImport } from './gtfs-ingestor.js';

export interface ActiveDatasetState {
  readonly active: StagedGtfsImport;
  readonly previous: StagedGtfsImport | null;
  readonly publishedAt: string;
}

/**
 * Manages atomic staging -> validation -> publication -> rollback transitions
 * while preserving the previous known-good dataset version for safe rollback.
 */
export class VersionedDatasetPublisher {
  private readonly staged = new Map<string, Map<string, StagedGtfsImport>>();
  private readonly active = new Map<string, ActiveDatasetState>();

  public stage(stagedImport: StagedGtfsImport): StagedGtfsImport {
    const cityCode = stagedImport.versionRecord.cityCode;
    const cityStages = this.staged.get(cityCode) ?? new Map<string, StagedGtfsImport>();
    cityStages.set(stagedImport.versionRecord.version, stagedImport);
    this.staged.set(cityCode, cityStages);
    return stagedImport;
  }

  public publish(
    cityCode: string,
    version: string,
    publishedAt: string = new Date().toISOString(),
  ): ActiveDatasetState {
    const candidate = this.staged.get(cityCode)?.get(version);
    if (!candidate) {
      throw new Error(`No staged dataset found for ${cityCode} version ${version}`);
    }
    if (candidate.versionRecord.validationStatus !== 'passed') {
      throw new Error(
        `Refusing to publish failed staging dataset ${cityCode}@${version}: ${candidate.versionRecord.validationErrors.join('; ')}`,
      );
    }

    const current = this.active.get(cityCode);
    // Idempotent publish when identical checksum is already active.
    if (
      current &&
      current.active.versionRecord.checksumSha256 === candidate.versionRecord.checksumSha256
    ) {
      return current;
    }

    const nextState: ActiveDatasetState = {
      active: candidate,
      previous: current?.active ?? null,
      publishedAt,
    };
    this.active.set(cityCode, nextState);
    return nextState;
  }

  public rollback(
    cityCode: string,
    rolledBackAt: string = new Date().toISOString(),
  ): ActiveDatasetState {
    const current = this.active.get(cityCode);
    if (!current || !current.previous) {
      throw new Error(`No previous known-good dataset available to rollback for ${cityCode}`);
    }
    const nextState: ActiveDatasetState = {
      active: current.previous,
      previous: current.active,
      publishedAt: rolledBackAt,
    };
    this.active.set(cityCode, nextState);
    return nextState;
  }

  public getActive(cityCode: string): ActiveDatasetState | null {
    return this.active.get(cityCode) ?? null;
  }
}
