# Kochi Metro (`kochi`) — Canonical Field Mapping

| GTFS Field                     | Canonical MetroAI Target                        | Transformation / Invariant                            |
| ------------------------------ | ----------------------------------------------- | ----------------------------------------------------- |
| `stops.stop_id`                | `station_provider_mappings.provider_station_id` | Preserved verbatim; mapped to internal `kochi:<slug>` |
| `stops.stop_name`              | `stations.name`                                 | Trimmed UTF-8 station display name                    |
| `stops.stop_lat`, `stop_lon`   | `stations.location` (`GEOGRAPHY(Point, 4326)`)  | Validated within `[-90, 90]` / `[-180, 180]`          |
| `stops.wheelchair_boarding`    | `stations.step_free_access`, `has_lifts`        | `'1'` -> `true`, otherwise `false` (never inferred)   |
| `routes.route_id`              | `transit_lines.line_id`                         | Normalized `kochi:<slug>`                             |
| `routes.route_color`           | `transit_lines.color_hex`                       | 6-digit hex prefixed with `#`; fallback `#0A47C2`     |
| `stop_times` consecutive pairs | `transit_segments.estimated_minutes`            | Parsed via `parseGtfsTimeSeconds` (`>= 1` min)        |
