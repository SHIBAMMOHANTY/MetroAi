-- MetroAI initial schema: multi-city transit stations, PostGIS spatial index,
-- indoor navigation graph, and transactional outbox.

CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS cities (
  city_code TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  timezone TEXT NOT NULL,
  locales TEXT[] NOT NULL DEFAULT ARRAY['en'],
  operator_id TEXT NOT NULL,
  active_dataset_version TEXT NOT NULL,
  capabilities JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stations (
  station_id TEXT NOT NULL,
  city_code TEXT NOT NULL REFERENCES cities(city_code) ON DELETE RESTRICT,
  dataset_version TEXT NOT NULL,
  name TEXT NOT NULL,
  line_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  location GEOGRAPHY(Point, 4326) NOT NULL,
  step_free_access BOOLEAN NOT NULL DEFAULT FALSE,
  has_lifts BOOLEAN NOT NULL DEFAULT FALSE,
  has_tactile_paving BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (city_code, dataset_version, station_id)
);

CREATE INDEX IF NOT EXISTS idx_stations_city_dataset
  ON stations (city_code, dataset_version);

CREATE INDEX IF NOT EXISTS idx_stations_location_gist
  ON stations USING GIST (location);

CREATE TABLE IF NOT EXISTS indoor_nodes (
  node_id TEXT NOT NULL,
  city_code TEXT NOT NULL,
  dataset_version TEXT NOT NULL,
  station_id TEXT NOT NULL,
  node_type TEXT NOT NULL CHECK (
    node_type IN ('platform', 'gate', 'corridor', 'stairs', 'escalator', 'lift', 'concourse', 'entrance_exit')
  ),
  level_label TEXT NOT NULL,
  label TEXT NOT NULL,
  accessible BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (city_code, dataset_version, station_id, node_id),
  FOREIGN KEY (city_code, dataset_version, station_id)
    REFERENCES stations (city_code, dataset_version, station_id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS indoor_edges (
  edge_id TEXT NOT NULL,
  city_code TEXT NOT NULL,
  dataset_version TEXT NOT NULL,
  station_id TEXT NOT NULL,
  from_node_id TEXT NOT NULL,
  to_node_id TEXT NOT NULL,
  connector_type TEXT NOT NULL CHECK (
    connector_type IN ('gate', 'corridor', 'stairs', 'escalator', 'lift')
  ),
  bidirectional BOOLEAN NOT NULL DEFAULT TRUE,
  step_free BOOLEAN NOT NULL DEFAULT FALSE,
  out_of_service BOOLEAN NOT NULL DEFAULT FALSE,
  estimated_seconds INTEGER NOT NULL CHECK (estimated_seconds >= 0),
  instruction TEXT NOT NULL,
  PRIMARY KEY (city_code, dataset_version, station_id, edge_id),
  FOREIGN KEY (city_code, dataset_version, station_id, from_node_id)
    REFERENCES indoor_nodes (city_code, dataset_version, station_id, node_id)
    ON DELETE CASCADE,
  FOREIGN KEY (city_code, dataset_version, station_id, to_node_id)
    REFERENCES indoor_nodes (city_code, dataset_version, station_id, node_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_indoor_edges_station
  ON indoor_edges (city_code, dataset_version, station_id);

CREATE TABLE IF NOT EXISTS outbox_events (
  event_id UUID PRIMARY KEY,
  aggregate_type TEXT NOT NULL,
  aggregate_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  published_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_outbox_unpublished
  ON outbox_events (created_at)
  WHERE published_at IS NULL;
