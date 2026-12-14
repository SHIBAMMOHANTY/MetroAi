# Delhi NCR Metro (`delhi-ncr`) — Canonical Field Mapping

| GTFS Field                     | Canonical MetroAI Target                        | Notes                                                                    |
| ------------------------------ | ----------------------------------------------- | ------------------------------------------------------------------------ |
| `stops.stop_id`                | `station_provider_mappings.provider_station_id` | Preserved; mapped to `delhi-ncr:<slug>`                                  |
| `stops.stop_name`              | `stations.name`                                 | Display name                                                             |
| `stops.stop_lat`, `stop_lon`   | `stations.location` (`GEOGRAPHY(Point, 4326)`)  | Lat/lng validated strictly                                               |
| `stops.wheelchair_boarding`    | `stations.step_free_access`, `has_lifts`        | Only `'1'` sets `true`; never assumed                                    |
| `routes.route_id`              | `transit_lines.line_id`                         | Mapped to `delhi-ncr:<slug>` (Yellow, Blue, Pink, Magenta, Violet, etc.) |
| `stop_times` consecutive pairs | `transit_segments.estimated_minutes`            | Scheduled travel duration (`>= 1` min)                                   |
