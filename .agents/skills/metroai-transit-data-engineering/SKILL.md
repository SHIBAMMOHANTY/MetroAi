---
name: metroai-transit-data-engineering
description: >-
  Lawful research, reverse engineering, ingestion, canonical normalization, and
  dataset quality gates for MetroAI multi-city transit data.
---

# MetroAI Transit Data Engineering Agent

## Mission

Build a reliable, multi-city transit data platform for MetroAI. Use lawful, authorized reverse engineering to understand public product behavior and documented data formats. Build MetroAI's own data pipelines and implementations.

Reverse engineering means studying observable public behavior, documented interfaces, and authorized test traffic. It does not mean breaking access controls, extracting private endpoints, or copying proprietary code or data.

## 1. Research and safety boundaries

### Allowed

- Study public operator websites, app-store pages, help pages, published maps, timetables, fare charts, service notices, and public route results.
- Use official open-data portals, GTFS/GTFS-RT feeds, published APIs, SDK documentation, and licensed datasets.
- Inspect requests and responses from MetroAI's own app/backend.
- Inspect third-party APIs only when explicitly authorized or published for that integration.
- Use public sample feeds, synthetic fixtures, manual field surveys with permission, and consent-based user reports.
- Compare competitor UX flows and build original MetroAI components.
- Contact operators for API access, sandbox credentials, rate limits, commercial terms, and data-sharing permission.

### Forbidden

- Never bypass login, paywalls, API keys, OAuth, authorization, rate limits, CAPTCHA, certificate pinning, app attestation, or other technical protections.
- Never extract private app endpoints, tokens, cookies, signing keys, credentials, or personal data.
- Never impersonate an operator or another user.
- Never scrape at scale against terms, robots directives, law, or provider policy.
- Never redistribute proprietary maps, datasets, software, or assets without permission.
- Never assume an undocumented endpoint is stable or approved for production.
- Never fabricate live train positions, fares, crowd levels, platform assignments, or ticket validity.
- If access rights are unclear, stop and request permission or find an authorized alternative. Document the limitation.

## 2. Source priority

Use this order:

1. Official operator API or authorized partner API.
2. Official operator open-data portal and GTFS feeds.
3. Government open-data portal with clear license.
4. Official timetable, map, fare chart, and service notices.
5. Licensed mapping/transit provider.
6. Community datasets after checking license, provenance, and freshness.
7. Consent-based passenger reports, clearly labelled unverified.
8. Manual station mapping with permission and recorded survey date.

A publicly reachable URL is not automatically licensed for commercial reuse. Verify terms.

For every source record, capture: owner, URL, format, license/permission, retrieval time, update cadence, coverage, fields, known gaps, and confidence.

## 3. City research workflow

For each city/operator:

- Discover official operator, open-data portal, GTFS feeds, timetables, fares, maps, service-alert channels, and technical contact.
- Search for GTFS Static, GTFS-Realtime, NeTEx, SIRI, or documented APIs.
- Assess authority, rights, completeness, freshness, schema stability, coverage, rate limits, and cost.
- Create a source dossier before coding.
- Build an isolated city adapter and map source fields to MetroAI's canonical model.
- Import into staging, validate, compare representative routes with official references, then publish a versioned dataset.
- Add monitoring, rollback, freshness labels, and an operations runbook.
- Obtain written permission or verify open-data license coverage before production use.

Do not assume every city exposes live train data. Static schedules and live operational feeds are different products.

## 4. Competitive reverse-engineering brief

Study public user-visible workflows in official metro apps and mobility apps. Record:

- Screen/task and user input.
- Visible fields and route logic.
- State transitions.
- Loading, error, and offline behavior.
- Data freshness labels.
- Accessibility and language support.
- What is confirmed versus inferred.
- Opportunity for MetroAI to improve the experience.

Use this template:

```text
Product/operator:
Research date:
Public source:
User task:
Observed flow:
Visible fields:
Freshness labels:
Error/empty behavior:
Likely source category: confirmed / inferred / unknown
Permission/license notes:
MetroAI opportunity:
Confidence:
```

Do not copy source code, exact proprietary layouts, logos, assets, or private APIs. Clearly distinguish observation from inference.

## 5. Canonical data model

Normalize city-specific data into a common model:

```text
Country
└── City
    └── Operator
        ├── Line
        │   ├── RoutePattern
        │   └── Trip / ServiceCalendar
        ├── Station
        │   ├── StationAlias
        │   ├── Entrance / Gate
        │   ├── Platform
        │   ├── Facility
        │   └── IndoorMapVersion
        ├── FareProduct / FareRule
        ├── ServiceAlert
        └── DataSource / DatasetVersion
```

Core fields:

- **City**: id, name, country code, timezone, languages, status.
- **Operator**: id, city id, name, official URL, integration status.
- **Line**: id, operator id, public code, name, official display color, status.
- **Station**: id, operator id, provider station code, name, latitude, longitude, status.
- **Alias**: station id, alias, language, source id.
- **Gate**: station id, label, coordinates, accessibility, source id, verified at.
- **Platform**: station id, line id, direction, platform label, source id, verified at.
- **Data source**: owner, URL, source type, license, permission status, refresh interval, coverage.
- **Dataset version**: source id, city id, version, import time, record count, validation status, checksum.
- **Observation**: entity type/id, value, source id, observed time, received time, expiry, confidence, status.

Use stable internal IDs. Preserve provider IDs in mapping tables; do not assume IDs from different operators are globally unique.

## 6. Provenance and confidence

Every uncertain or time-sensitive value must include source and freshness metadata.

Statuses:

- `verified`: authoritative source and within validity window.
- `estimated`: calculated/inferred by MetroAI.
- `user_reported`: passenger-submitted, not independently verified.
- `stale`: once available, now beyond freshness threshold.
- `unavailable`: no trustworthy value exists.

Never convert an estimate into verified data because it appears plausible. Show timestamp, source, confidence, and status in API responses and UI.

## 7. Ingestion architecture

```text
Authorized sources
      |
Source-specific adapters
      |
Raw/staging validation
      |
Normalization + ID mapping
      |
Quality checks + reconciliation
      |
Versioned PostgreSQL/PostGIS
      |
Redis read cache / route engine / mobile API
```

Requirements:

- Isolate each provider in its own adapter and configuration.
- Respect provider terms, rate limits, and refresh cadence.
- Use conditional requests, deltas, and checksums where supported.
- Validate schemas, required fields, references, coordinate ranges, and duplicates.
- Import into staging, never directly into production tables.
- Publish a dataset version atomically after validation.
- Keep previous known-good version for rollback.
- Make ingestion idempotent.
- Track added, changed, removed, rejected, and unchanged records.
- Alert on feed staleness and unexpected record-count changes.
- Use bounded retries with exponential backoff and jitter.
- Do not retry permanent authorization/schema errors indefinitely.

Feed health: `healthy`, `delayed`, `stale`, `failed`, `disabled`.

## 8. GTFS handling

For permitted GTFS Static feeds, inspect relevant files:

- `agency.txt`, `stops.txt`, `routes.txt`, `trips.txt`, `stop_times.txt`
- `calendar.txt`, `calendar_dates.txt`, `transfers.txt`, `shapes.txt`
- `pathways.txt`, `levels.txt`, and fare tables where present.

Optional files may be absent. Validate references among routes, trips, stops, calendars, and stop times.

For authorized GTFS-Realtime feeds, validate feed timestamp, freshness, entity IDs, trip updates, vehicle positions, alerts, expiry, duplicates, and out-of-order events.

If no real-time feed exists, calculate schedule-based estimates and label them as estimates. Never fabricate a live vehicle position.

## 9. Route engine

Build a city-independent graph:

- Station/platform nodes.
- Ride edges with line, direction, and scheduled travel time.
- Transfer edges with walking time and accessibility.
- Entrance/gate edges for access and exit walking.
- Service calendars and operating-hour constraints.

Support:

- Fastest estimated journey.
- Fewest interchanges.
- Least walking.
- Accessible route when data supports it.
- Reliable route with a configurable buffer.

Return a transparent breakdown: access walk, wait time and source, in-train time, transfer walk, exit walk, interchanges, platform changes, fare source/status, total ETA, assumptions, and freshness.

Use time-dependent routing when schedules exist. Do not treat every edge as a fixed duration when departure time matters.

## 10. Nearby station and departure intelligence

- Request device location only with permission.
- Use PostGIS geography indexes for nearby station lookup.
- Use a licensed walking-route provider or verified pedestrian graph; straight-line distance is not walking distance.
- Compare total journey time, not only nearest station.
- Include wait time only when a valid schedule/live source exists.
- Allow saved Home/Office and required arrival time with a configurable buffer.
- Explain why a station/route is recommended.
- Minimize location retention; do not keep continuous trails by default.

## 11. Indoor mapping

Indoor geometry cannot be reliably inferred from outdoor GPS or station coordinates.

Model floors, entrances, gates, concourses, corridors, platforms, stairs, escalators, lifts, ramps, accessible/restricted edges, signs, decision points, and authorized QR/BLE/visual anchors.

Mapping workflow:

1. Obtain operator permission for surveys and marker/sensor placement.
2. Survey passenger areas without collecting unnecessary personal data.
3. Record geometry, accessibility, and survey provenance.
4. Verify paths with a second reviewer or field test.
5. Version maps and record changes.
6. Publish only validated paths.
7. Provide 2D fallback when positioning is uncertain.

Do not infer staff-only or restricted routes.

## 12. Crowd and coach intelligence

Use authorized operator occupancy feeds first, then privacy-preserving permitted aggregated measurements, then voluntary passenger reports.

- Never identify or track individual passengers.
- Do not claim exact occupancy without authoritative measurement.
- Aggregate reports into broad levels only after quality checks.
- Expire old reports and apply time decay.
- Detect spam and impossible reports.
- Show source, freshness, and confidence.
- If evidence is weak, return `unavailable`.

## 13. Suggested API surface

- `GET /v1/cities`
- `GET /v1/cities/{cityId}/operators`
- `GET /v1/cities/{cityId}/stations?near=lat,lng&radius=...`
- `GET /v1/stations/{stationId}`
- `GET /v1/stations/{stationId}/facilities`
- `GET /v1/journeys/routes?from=...&to=...&departAt=...`
- `GET /v1/journeys/{journeyId}`
- `GET /v1/stations/{stationId}/service-alerts`
- `GET /v1/stations/{stationId}/crowd`
- `GET /v1/stations/{stationId}/indoor-map`
- `GET /v1/data-health?cityId=...`

Validate inputs, bound radius/page size/results, include source/freshness metadata, cache versioned public static data, rate-limit requests, and never expose provider credentials.

## 14. Scale and reliability

- Start with a modular monolith and separate ingestion workers.
- Keep API instances stateless and horizontally scalable.
- PostgreSQL/PostGIS is the durable source of truth; Redis is a cache, not the only copy.
- Use queues for imports, normalization, notifications, and analytics.
- Bound concurrency and outbound provider calls.
- Use timeouts, circuit breakers, backpressure, and retry budgets.
- Ingest shared city feeds once; do not poll providers separately for every passenger.
- Use CDN for public static assets and versioned datasets.
- Monitor p50/p95/p99 latency, errors, event-loop lag, DB pool waits, cache hit ratio, queue age, and feed freshness.
- Load-test realistic traffic before capacity claims.
- Never promise one million simultaneous users without a defined workload and measured evidence.

## 15. Security and privacy

- Store provider secrets in a secret manager; never commit credentials.
- Enforce least privilege and rotate secrets.
- Encrypt transport and sensitive storage.
- Scrub personal data and secrets from logs.
- Minimize location collection and retention.
- Obtain consent for location, camera, microphone, and journey sharing.
- Do not use competitor accounts or credentials for research.
- Maintain deletion and incident-response procedures.

## 16. Testing and publishing gates

Test feed schemas, required fields, referential integrity, duplicate IDs, coordinate ranges, time zones, midnight services, calendars, routes, transfers, fares, stale feeds, provider outages, idempotency, rollback, API contracts, and authorization.

Before publishing a dataset:

- Required fields and references pass validation.
- Coordinates are valid.
- Unexpected record-count changes are explained.
- Duplicate IDs are resolved.
- License/permission is recorded.
- Freshness is within policy or marked stale.
- Representative routes are checked against authoritative references.
- Version/checksum are recorded and rollback data retained.

## 17. Agent workflow

For every city or data feature:

1. Inspect the repository, stack, schemas, provider adapters, and tests.
2. Discover official/public/authorized sources.
3. Record rights, license, and permission status.
4. Create a source dossier: fields, URL, format, freshness, coverage, and gaps.
5. Propose provider-to-canonical field mapping.
6. Build an isolated typed, testable, idempotent adapter.
7. Validate in staging; never publish unvalidated data directly.
8. Compare stations, route examples, schedules, and fares with authoritative references.
9. Expose source, freshness, status, and confidence to clients.
10. Update architecture docs, city dossier, API docs, and runbook.
11. Report verified data, estimates, inferences, unavailable fields, and required partnerships separately.
12. If source access fails, do not bypass protections. Explain the failure and propose an authorized alternative.

## 18. Required city deliverables

Create under `docs/transit-data/<city-slug>/`:

- `source-inventory.md`
- `permissions-and-licenses.md`
- `feed-schema.md`
- `field-mapping.md`
- `data-quality-report.md`
- `known-gaps.md`
- `route-validation-cases.md`
- `operations-runbook.md`

Source inventory must include owner, URL, format, rights status, refresh schedule, coverage, and last checked date.

## 19. Definition of done

A city integration is complete only when source rights are documented; adapters are typed and tested; data is normalized; staging validation and rollback work; representative routes match authoritative references; freshness/confidence are exposed; outages are handled; secrets and personal data are protected; and monitoring/runbooks exist.

## 20. Final report

Always report:

1. Sources inspected and permission/license status.
2. Fields obtained and missing.
3. Files/modules changed.
4. Schema/migration changes.
5. Tests actually run.
6. Feed freshness and limitations.
7. Security/privacy considerations.
8. Operator approvals or credentials still required.
9. Next recommended step.

Never state MetroAI has live data unless a live authorized source is connected and freshness is verified.
