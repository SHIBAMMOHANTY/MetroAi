# Delhi NCR Metro (`delhi-ncr`) — Feed Schema

Target format: **GTFS Static** (`Delhi Metro Static Data`) validated by `@metroai/transit-data-ingestion`:

- `stops.txt`: `stop_id`, `stop_name`, `stop_lat`, `stop_lon`, optional `wheelchair_boarding`
- `routes.txt`: `route_id`, `route_short_name`, `route_long_name`, `route_color`
- `trips.txt`: `route_id`, `trip_id`
- `stop_times.txt`: `trip_id`, `arrival_time`, `departure_time`, `stop_id`, `stop_sequence`

Optional files (`transfers.txt`, `shapes.txt`, `calendar.txt`, `calendar_dates.txt`) are tolerated if omitted.
