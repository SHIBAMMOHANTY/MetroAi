# Delhi NCR Metro (`delhi-ncr`) — Data Quality Report

- **Current Runtime Status**: `feedHealth: disabled`, `datasetVersion: catalog-pending-ingestion`, `stationCount: 0` (awaiting portal-licensed DMRC static GTFS download and staging validation).
- **Enforced Staging Gates**: Coordinate bounds, duplicate stop/route/trip rejection, FK validation (`stop_times -> trips -> routes`, `stop_times -> stops`), post-midnight timestamp handling, SHA-256 checksum, and diff reporting.
