# Kochi Metro (`kochi`) — Route Validation Cases

Pre-publication staging verification cases to run once `kmrl-gtfs-static` is imported into staging:

1. **Corridor Terminal-to-Terminal**: Validate route resolution from northern terminal (`Aluva`) to southern operational terminal on Blue Line against published KMRL timetable stop sequence and total runtime.
2. **Central CBD Segment (`MG Road` <-> `Maharaja's College`)**: Verify consecutive stop travel duration, step-free flag propagation, and `static_schedule_only` provenance labeling.
3. **Post-Midnight / Late-Evening Service Boundary**: Verify `parseGtfsTimeSeconds` parses `24:xx:xx` entries without negative duration errors.
4. **Step-Free Filter Gate**: Verify `requireStepFree=true` excludes segments/stations lacking `wheelchair_boarding=1`.
