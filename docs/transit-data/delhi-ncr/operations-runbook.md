# Delhi NCR Metro (`delhi-ncr`) — Operations Runbook

1. **Verify Terms**: Confirm active `LicenceAgreement1.0.pdf` compliance and attribution to DMRC & Delhi Transport Department.
2. **Stage**: Ingest `dmrc-otd-gtfs-static` into staging via `@metroai/transit-data-ingestion`; verify zero `validationErrors` and inspect record-count delta vs previous version.
3. **Validate Routes**: Run `route-validation-cases.md` checks in staging before publishing.
4. **Publish & Rollback**: Promote atomically via `VersionedDatasetPublisher.publish` (or PostgreSQL `dataset_versions`); use `rollback('delhi-ncr')` immediately if anomalies occur.
5. **Monitor**: Inspect `GET /v1/data-health?cityCode=delhi-ncr` for `feedHealth`, `stationCount`, and staleness alerts.
