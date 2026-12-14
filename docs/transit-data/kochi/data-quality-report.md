# Kochi Metro (`kochi`) — Data Quality Report

- **Current Runtime Status**: `feedHealth: disabled`, `datasetVersion: catalog-pending-ingestion`, `stationCount: 0` (awaiting downloaded & staged KMRL GTFS static package).
- **Staging Validation Gates Enforced** (`workers/transit-data-ingestion`):
  - Duplicate ID rejection across `stop_id`, `route_id`, `trip_id`.
  - Geographic bounds rejection (`lat`/`lng`).
  - Foreign-key validation (`trips.route_id`, `stop_times.trip_id`, `stop_times.stop_id`).
  - Post-midnight GTFS timestamp parsing (`24:00:00+`).
  - Deterministic SHA-256 checksum & diff tracking (`added`, `changed`, `removed`, `rejected`, `unchanged`).
