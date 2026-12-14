# ADR 0001: Modular Monolith, PostgreSQL+PostGIS, and City Adapters

- **Status**: Accepted
- **Date**: 2026-12-14

## Context

MetroAI requires multi-city transit planning, geospatial nearby-station queries, indoor station graph routing, and strict truthfulness around live vs. static data. Premature microservices would add operational complexity without measured throughput justification.

## Decision

1. **Modular monolith backend (`apps/api`)** using Node.js 22 LTS, TypeScript (strict), and Fastify. Domain modules enforce `presentation -> application -> domain`, with infrastructure implementing ports.
2. **PostgreSQL + PostGIS** as the durable source of truth for cities, stations (`GEOGRAPHY(Point, 4326)` + GIST index), indoor nodes/edges, and transactional outbox events.
3. **Redis** strictly as disposable cache-aside and short-lived coordination with TTL jitter and graceful bypass if unavailable.
4. **Multi-city adapter registry (`CityAdapterRegistry`)** so cities and operators plug in via versioned datasets and adapters rather than scattered conditionals.

## Consequences

- Single deployable API artifact with clean module boundaries that can be extracted to workers or services only when profiling or scaling demands it.
- Static fallback behavior is built into the core journey planner from day one.
