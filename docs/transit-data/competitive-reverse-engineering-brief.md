# MetroAI Competitive Reverse-Engineering & Optimization Brief

Research date: `2026-12-14`
Methodology: Lawful public workflow inspection via official operator documentation, app-store descriptions, and public open-data portals (`otd.delhi.gov.in`, `kochimetro.org/open-data`, `mobilitydatabase.org`). No private endpoints, accounts, credentials, or proprietary assets were inspected or copied.

---

## Brief 1 — DMRC Momentum 2.0 (Delhi Sarthi)

```text
Product/operator: DMRC Momentum 2.0 (Delhi Metro Rail Corporation)
Research date: 2026-12-14
Public source: Official DMRC website, App Store / Play Store product pages, OTD Delhi portal
User task: Point-to-point metro journey planning, interchange discovery, QR ticketing, nearby station lookup
Observed flow:
  1. Launch -> quick OTP sign-in (for ticketing) or direct route planner access
  2. Search/select origin & destination station names across DMRC, Rapid Metro, and Noida Aqua corridors
  3. View dual route comparison (Shortest vs Optimal / Fewer Interchanges) with fare, stop count, and interchange points
  4. Generate Single/Multiple Journey QR tickets or inspect station facilities/first-last train times
Visible fields: Station names, line colors, estimated duration, station count, fare, interchange station names, platform hints
Freshness labels: Schedule-derived estimates; ticketing reflects transaction state (inferred; live train delay labels limited)
Error/empty behavior: Legacy apps struggled with alternate route selection and slow map rendering; Momentum 2.0 consolidates wallet/QR and planner flows
Likely source category: confirmed (static network timetables, official fare matrices, DMRC AFC QR backend); inferred (interchange buffer constants)
Permission/license notes: Static schedule GTFS published separately via otd.delhi.gov.in under LicenceAgreement1.0.pdf; ticketing & live APIs require DMRC partnership
MetroAI opportunity:
  - Return multi-criteria Pareto routes (Fastest + Optimal/Fewer Interchanges) in one API call without forcing OTP sign-in to plan
  - Always expose provenance/freshness badges (`estimated` vs `verified` vs `unavailable`) and never invent platform assignments
  - Pre-cache station search & 2D offline step lists so underground commuters never get stuck on map loads
Confidence: High on public UX structure; Unknown on internal private backend SLAs
```

---

## Brief 2 — Kochi Metro (KMRL Open Data / Kochi1 Public Workflows)

```text
Product/operator: Kochi Metro Rail Limited (KMRL)
Research date: 2026-12-14
Public source: https://kochimetro.org/open-data/ and KMRL open-data terms
User task: Commuter schedule lookup and multimodal metro + water metro discovery
Observed flow:
  1. Select corridor stations -> review station-to-station times and fare tables
  2. Access open-data GTFS static/realtime feeds published for third-party ecosystem apps
Visible fields: Stops (`stops.txt`), line color (`routes.txt`), scheduled stop times (`stop_times.txt`), wheelchair boarding flags
Freshness labels: Portal documents periodic static updates; live feeds explicitly separated from static schedule packages
Error/empty behavior: Missing optional GTFS files (`transfers.txt`, `pathways.txt`) must not break third-party consumers
Likely source category: confirmed (KMRL open-data GTFS license permits commercial & non-commercial apps with `"Contains data provided by Kochi Metro Rail Limited"`)
Permission/license notes: KMRL logos and non-public operational records excluded; attribution string mandatory
MetroAI opportunity:
  - Automatically stage, validate, checksum, and promote KMRL GTFS static ZIPs via `@metroai/transit-data-ingestion`
  - Preserve provider `stop_id` mappings while supporting atomic rollback to prior known-good dataset snapshots
Confidence: High
```

---

## Brief 3 — Namma Metro (BMRCL / ONDC Mobility Ecosystem)

```text
Product/operator: Bangalore Metro Rail Corporation Limited (BMRCL) / ONDC MaaS integrations
Research date: 2026-12-14
Public source: Mobility Database (mdb-3634), Bengaluru Open Data / WRI MaaS notices, public Vonter/bmrcl-gtfs mirror
User task: Search station names, compare green/purple/yellow corridor transfers, verify step-free access
Observed flow:
  1. Search origin and destination by station name (not internal IDs)
  2. View travel time, corridor switches (e.g., Majestic interchange), and fare/QR options via authorized ONDC buyers
Visible fields: Station names, route colors, shapes, transfers, fare attributes
Freshness labels: Community-curated / daily-validated static GTFS mirrors explicitly distinguished from live operator ONDC feeds
Error/empty behavior: Degrades to static schedule estimates when live feed or ONDC seller is unavailable
Likely source category: confirmed (static GTFS indexed via Mobility Database); inferred (live seller settlement latency)
Permission/license notes: Always verify upstream feed attribution and commercial ONDC network participant status before enabling ticketing
MetroAI opportunity:
  - Upgrade route planner from `O(V^2)` linear queue scan to `O((V + E) log V)` binary min-heap with cached adjacency graphs
  - Add `/v1/cities/:cityCode/stations?q=` autocomplete so mobile passengers search real station names instead of station IDs
Confidence: High on GTFS fields; Medium on live ONDC buyer UX specifics
```

---

## Optimization Actions Implemented from Reverse Engineering

1. **Algorithmic Route Engine (`apps/api/src/modules/journey-planning/domain/planner.ts`)**:
   - Replaced `O(V^2)` linear scan with a **Binary Min-Heap** (`O((V + E) log V)`) over **cached city/dataset adjacency graphs**.
   - Upgraded planner to search **two objective modes** (`fastest` with 0 transfer penalty, and `fewer_changes` with `INTERCHANGE_PENALTY_MINUTES = 6`) in one request, deduplicating identical paths and returning both options (`Fastest` + `Fewer Changes`) just like leading metro apps!
2. **Station Autocomplete Search (`GET /v1/cities/:cityCode/stations?q=...`)**:
   - Eliminates raw station ID entry (`From station ID`) by adding bounded server-side station search (`limit <= 50`) wired into mobile Plan autocomplete & Home/Office shortcut selection.
3. **Zero-Dependency GTFS ZIP Pipeline (`workers/transit-data-ingestion`)**:
   - Native `node:zlib` ZIP extractor + staging validator (`ingestGtfsStaticToStaging`) + `registerCityFromGtfsZip` runtime bridge so verified public GTFS `.zip` feeds can be ingested cleanly into `CityAdapterRegistry`.
