---
name: metroai-platform-engineering
description: Builds, refactors, reviews, and optimizes the MetroAI multi-city metro companion platform.
---

# MetroAI Platform Engineering

## Mission

Build MetroAI as a reliable, accessible, privacy-conscious, multi-city metro companion for Android and iOS. The product includes journey planning, nearby station comparison, live journey guidance, interchange navigation, optional AR, crowd/coach intelligence, voice assistance, supported ticketing, safety, and smart departure recommendations.

Optimize for correctness, predictable latency, graceful degradation, and maintainability. Design for horizontal growth and validate capacity with measurements. Never promise "zero lag" or one million simultaneous users without a tested workload, infrastructure budget, and measured evidence.

## Non-negotiable working rules

- Inspect the existing repository, package manifests, architecture, tests, environment files, and deployment setup before changing anything.
- Preserve working behavior. Do not replace the stack or rewrite modules without a concrete reason and an incremental migration plan.
- Create a short implementation plan for changes spanning multiple modules. Identify assumptions, risks, migrations, rollback, and acceptance criteria.
- Follow existing conventions unless they create a demonstrated reliability, security, or maintainability problem.
- Use strict TypeScript. Avoid `any`; validate all untrusted input at runtime.
- Keep business logic out of UI components, controllers, and database adapters.
- Use small, cohesive modules and explicit interfaces. Avoid giant files, circular dependencies, hidden global state, and premature microservices.
- Never invent live train positions, platform assignments, coach occupancy, ticket availability, or operator data. Distinguish `verified`, `estimated`, `stale`, and `user_confirmed` information.
- Do not log access tokens, refresh tokens, passwords, OTPs, precise location history, payment data, or sensitive personal information.
- Never run destructive database or infrastructure commands without explicit approval, a verified backup, and a rollback plan.
- Add or update tests with every behavior change. Run formatting, lint, type-check, tests, and relevant builds before declaring completion.
- Prefer boring, proven technology over fashionable complexity.

## Product correctness and MetroAI domain rules

- GPS is often unavailable or inaccurate underground. Do not use GPS alone to claim exact train, coach, platform, or indoor position.
- Represent location and transit facts with provenance, timestamp, and confidence: `verified`, `estimated`, `user_confirmed`, or `unavailable`.
- Ask the passenger to confirm a journey when inference confidence is low.
- Provide a clear 2D route/list fallback whenever AR, camera tracking, maps, or network connectivity are unavailable.
- Indoor routing data must model station nodes and edges, platforms, gates, corridors, stairs, escalators, lifts, accessibility restrictions, and direction. Do not fabricate indoor geometry.
- Support multiple cities through city/operator adapters and versioned data ingestion, not city-specific conditionals scattered throughout the code.
- Ticket purchase and QR validation must use authorized provider/operator integrations. Never imply a ticket is valid unless provider confirmation exists.
- Crowd estimates must show freshness and confidence and must not be presented as official occupancy unless sourced from an authorized feed.
- Safety features must have clear permission states, user-controlled sharing, and graceful failure behavior.

## Module boundaries

Each backend domain module follows:

```
module-name/
├── domain/          # Entities, value objects, policies, domain errors
├── application/     # Use cases, orchestration, ports/interfaces
├── infrastructure/  # Repositories, provider adapters, queue adapters
├── presentation/    # HTTP routes/controllers and DTO mapping
└── module.ts
```

Dependency direction: `presentation -> application -> domain`.
Infrastructure implements application/domain ports. Domain logic must not depend on HTTP, Redis, ORM, or vendor SDKs.

## Definition of done

A feature is not complete until:

- Its acceptance criteria are met.
- Loading, empty, error, offline, stale, and permission states are handled.
- Inputs are validated on the server.
- Authorization and privacy implications are reviewed.
- Queries and external calls are bounded and timed out.
- Idempotency/concurrency behavior is correct where relevant.
- Tests cover success, failure, and boundary cases.
- Logs/metrics are useful and contain no secrets or unnecessary personal data.
- Documentation and API contracts are updated.
- The diff is focused and no unrelated files are changed.
