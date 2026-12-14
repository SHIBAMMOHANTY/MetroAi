# Kochi Metro (`kochi`) — Operations Runbook

1. **Pre-Ingestion Check**: Confirm attribution string (`"Contains data provided by Kochi Metro Rail Limited"`) is visible in app attribution/source metadata.
2. **Stage**: Run `ingestGtfsStaticToStaging` against the verified KMRL GTFS bundle and inspect `validationStatus`, `validationErrors`, and `diff` counts.
3. **Publish**: Call `VersionedDatasetPublisher.publish('kochi', version)` only when `validationStatus === 'passed'` and representative route checks pass.
4. **Rollback**: If unexpected station drops or route mismatches appear, immediately run `VersionedDatasetPublisher.rollback('kochi')` or re-point `cities.active_dataset_version` to the previous known-good checksummed version.
5. **Feed Health Monitoring**: Poll `GET /v1/data-health?cityCode=kochi`; alert if `feedHealth` transitions to `stale` or `failed`.
