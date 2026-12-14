# Kochi Metro (`kochi`) — Feed Schema

Target feed specification: **GTFS Static** processed by `@metroai/transit-data-ingestion` (`ingestGtfsStaticToStaging`).

- `agency.txt` (optional metadata): `agency_id`, `agency_name`, `agency_timezone`
- `stops.txt` (required): `stop_id`, `stop_name`, `stop_lat` (`-90..90`), `stop_lon` (`-180..180`), optional `wheelchair_boarding`
- `routes.txt` (required): `route_id`, `route_short_name`, `route_long_name`, `route_color`
- `trips.txt` (required): `route_id`, `trip_id`
- `stop_times.txt` (required): `trip_id`, `arrival_time` (`HH:MM:SS`, supports `>= 24:00:00`), `departure_time`, `stop_id`, `stop_sequence`

Optional GTFS files (`transfers.txt`, `calendar.txt`, `calendar_dates.txt`, `pathways.txt`) may be omitted by feed revisions and must degrade gracefully without breaking validation.
