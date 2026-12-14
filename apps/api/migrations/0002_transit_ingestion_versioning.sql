-- MetroAI expand-compatible schema for transit data sources, dataset versioning,
-- canonical lines, provider ID mappings, and scheduled ride/transfer segments.

CREATE TABLE IF NOT EXISTS data_sources (
  source_id TEXT PRIMARY KEY,
  city_code TEXT NOT NULL REFERENCES cities(city_code) ON DELETE RESTRICT,
  owner TEXT NOT NULL,
  source_url TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (
    source_type IN ('gtfs_static', 'gtfs_rt', 'operator_api', 'manual_survey')
  ),
  license TEXT NOT NULL,
  permission_status TEXT NOT NULL CHECK (
    permission_status IN ('open_license_verified', 'attribution_required', 'pending_approval', 'denied', 'unverified')
  ),
  refresh_interval_ms INTEGER NOT NULL CHECK (refresh_interval_ms > 0),
  coverage TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dataset_versions (
  city_code TEXT NOT NULL REFERENCES cities(city_code) ON DELETE RESTRICT,
  dataset_version TEXT NOT NULL,
  source_id TEXT NOT NULL REFERENCES data_sources(source_id) ON DELETE RESTRICT,
  checksum_sha256 TEXT NOT NULL,
  record_count INTEGER NOT NULL CHECK (record_count >= 0),
  validation_status TEXT NOT NULL CHECK (validation_status IN ('staging', 'passed', 'failed')),
  diff_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  published_at TIMESTAMPTZ,
  rolled_back_from_version TEXT,
  PRIMARY KEY (city_code, dataset_version)
);

CREATE INDEX IF NOT EXISTS idx_dataset_versions_city_published
  ON dataset_versions (city_code, published_at DESC NULLS LAST);

CREATE TABLE IF NOT EXISTS transit_lines (
  line_id TEXT NOT NULL,
  city_code TEXT NOT NULL REFERENCES cities(city_code) ON DELETE RESTRICT,
  dataset_version TEXT NOT NULL,
  operator_id TEXT NOT NULL,
  public_code TEXT NOT NULL,
  name TEXT NOT NULL,
  color_hex TEXT NOT NULL,
  PRIMARY KEY (city_code, dataset_version, line_id)
);

CREATE TABLE IF NOT EXISTS station_provider_mappings (
  city_code TEXT NOT NULL REFERENCES cities(city_code) ON DELETE RESTRICT,
  source_id TEXT NOT NULL REFERENCES data_sources(source_id) ON DELETE RESTRICT,
  provider_station_id TEXT NOT NULL,
  internal_station_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (city_code, source_id, provider_station_id)
);

CREATE INDEX IF NOT EXISTS idx_station_provider_mappings_internal
  ON station_provider_mappings (city_code, internal_station_id);

CREATE TABLE IF NOT EXISTS transit_segments (
  segment_id TEXT NOT NULL,
  city_code TEXT NOT NULL,
  dataset_version TEXT NOT NULL,
  line_id TEXT NOT NULL,
  from_station_id TEXT NOT NULL,
  to_station_id TEXT NOT NULL,
  estimated_minutes NUMERIC(6, 2) NOT NULL CHECK (estimated_minutes >= 0),
  step_free BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (city_code, dataset_version, segment_id),
  FOREIGN KEY (city_code, dataset_version, from_station_id)
    REFERENCES stations (city_code, dataset_version, station_id)
    ON DELETE CASCADE,
  FOREIGN KEY (city_code, dataset_version, to_station_id)
    REFERENCES stations (city_code, dataset_version, station_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_transit_segments_lookup
  ON transit_segments (city_code, dataset_version, from_station_id);
