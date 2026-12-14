# Kochi Metro (`kochi`) — Known Gaps

1. **Live Train Positions & Delays**: No authorized GTFS-RT feed connected; journey planner sets `fallbackMode: 'static_schedule_only'` once static GTFS is imported.
2. **Platform Assignments**: Not included in basic static stops; marked `unavailable` in route responses.
3. **Indoor Routing Graph**: Station gates, concourses, lifts, and escalators require operator-permitted field survey; `indoorRouting: false`.
4. **Crowd / Coach Occupancy**: No official occupancy telemetry connected; returns `level: 'unavailable'`.
5. **Ticketing & QR Validation**: No authorized KMRL ticketing API integrated; ticketing tab displays honest empty state.
