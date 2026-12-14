# Delhi NCR Metro (`delhi-ncr`) — Route Validation Cases

Staging validation cases to compare against published DMRC timetable & fare references prior to promotion:

1. **Single-Line Corridor**: Yellow Line north-south corridor segment count and scheduled travel minutes.
2. **Single Interchange Journey**: Multi-line journey requiring one transfer (e.g., Blue <-> Yellow or Pink <-> Blue) checking interchange count (`1`) and explicit `static_schedule_only` fallback flag.
3. **Multi-Interchange Accessible Journey**: Verify `requireStepFree=true` avoids unverified stations/edges when `wheelchair_boarding != 1`.
4. **Late-Night Boundary**: Verify post-midnight `24:xx:xx` trips ingest cleanly without negative durations.
