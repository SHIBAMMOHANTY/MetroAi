# MetroAI

Accessible, privacy-conscious, multi-city metro companion platform.

## Workspace Structure

- `packages/domain` — Pure domain policies, provenance/confidence models, and indoor graph pathfinding.
- `packages/contracts` — Shared Zod schemas and API response/error contracts.
- `packages/config` — Shared strict TypeScript configuration.
- `apps/api` — Fastify modular monolith API, PostGIS migrations, Redis cache-aside, OpenAPI (`/v1/openapi.json`).
- `apps/mobile` — Expo Router mobile app (development build target; 2D fallback for AR/maps).
- `infra/docker` — Local PostgreSQL + PostGIS and Redis via Docker Compose.
- `docs/` — Architecture Decision Records (ADRs) and system overview.

## Prerequisites

- Node.js `>= 22.0.0` and npm `>= 10.0.0`
- Docker (optional, for local PostgreSQL + PostGIS and Redis)

## Getting Started

1. Copy environment defaults:
   ```powershell
   Copy-Item .env.example .env
   ```
2. Install workspace dependencies:
   ```powershell
   npm install
   ```
3. (Optional) Start local PostgreSQL + PostGIS and Redis:
   ```powershell
   docker compose -f infra/docker/docker-compose.yml up -d
   npm run migrate --workspace=@metroai/api
   ```
4. Build shared packages and run checks:
   ```powershell
   npm run build
   npm run typecheck
   npm run lint
   npm run format:check
   npm test
   ```
5. Start the API locally:
   ```powershell
   npm run dev --workspace=@metroai/api
   ```
   Verify `GET http://localhost:3001/healthz`, `GET http://localhost:3001/readyz`, and `GET http://localhost:3001/v1/openapi.json`.

> **Note on Expo mobile AR:** Native ARCore/ARKit modules require an Expo development build (`expo run:android` / `expo run:ios`), not Expo Go. The app always preserves a 2D step-by-step route fallback.
