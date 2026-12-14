# MetroAI Architecture Overview

## Monorepo Layout

- `packages/domain`: Pure domain types and invariants (`provenance`, `indoor` routing, `crowd`, `ticketing`, `safety`, `air-quality`, `ingestion`). Zero HTTP, ORM, or vendor dependencies.
- `packages/contracts`: Shared Zod schemas and TypeScript DTOs for API boundaries, error envelopes, `/v1/data-health`, and client validation.
- `workers/transit-data-ingestion`: Canonical GTFS Static CSV parser, staging validation, SHA-256 dataset checksums, and atomic publish/rollback pipeline (`VersionedDatasetPublisher`).
- `apps/api`: Fastify modular monolith (`cities`, `stations`, `journey-planning`, `indoor-routing`, `air-quality`, `data-health`), PostgreSQL + PostGIS versioned migrations (`0001`, `0002`), Redis cache-aside, and OpenAPI (`/v1/openapi.json`).
- `apps/mobile`: Expo Router + TypeScript foundation with TanStack Query, Zustand (transient UI state only), intentional light/dark theme tokens, and 2D route/list fallback adapters for AR and maps.
- `infra/docker`: Local PostgreSQL+PostGIS and Redis containers.

## Data Provenance & Graceful Degradation

Every transit or location fact carries `confidence` (`verified`, `estimated`, `user_confirmed`, `unavailable`), `source`, `sourceId`, and `observedAt`:

- **Live train / platform feeds unavailable**: Journey planner falls back to `static_schedule_only`, marks platform assignments `unavailable`, and sets `requiresPassengerConfirmation: true` unless the passenger explicitly confirmed their station.
- **Crowd feeds unavailable**: Returns `level: 'unavailable'` and `isOfficialOperatorFeed: false` — never fabricated occupancy.
- **AR / Maps unavailable**: Mobile app uses `fallbackArAdapter` and `defaultMapAdapter` to present accessible 2D step lists.

## Capacity Validation Policy

Horizontal scaling targets (e.g., high concurrent commuter load) must be validated with documented load tests (`k6` or equivalent) measuring p50/p95/p99 latency, error rate, DB pool wait, Redis hit ratio, and event-loop lag on target infrastructure before making capacity claims.
