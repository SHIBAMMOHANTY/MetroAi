# MetroAI Official Metro Ticketing Integration Dossier

**Last reviewed:** 2026-12-14  
**Scope:** Indian Multi-City Metro Rail QR Ticketing (`ONDC:TRV11`, Authorized BSP Aggregators, NCMC)

---

## 1. Can You Call a Direct "Government Metro API" Directly?

**Short answer:** There is **no unauthenticated public government API** to mint valid Metro AFC QR tickets. However, India's metro corporations (DMRC, KMRL, CMRL, BMRCL, MMRDA/MMMOCL, etc.) expose standardized open-network ticketing through **ONDC Mobility (`ONDC:TRV11`)**, plus commercial partnerships or authorized **BSP (Buyer-Side Participant) Aggregators**.

Attempting to scrape, replay, or extract tokens/private endpoints from consumer metro apps (e.g., DMRC Momentum 2.0, Kochi1, Namma Metro) is **prohibited** under technical access-control, anti-tamper, and provider terms rules.

---

## 2. Lawful Open Architecture & Protocol Analysis (`ONDC:TRV11`)

Publicly documented ONDC / Beckn specifications studied from official repositories:

| Item                      | Public Reference                                                                                      |
| ------------------------- | ----------------------------------------------------------------------------------------------------- |
| Specification repo        | `https://github.com/ONDC-Official/mobility-specification`                                             |
| ONDC TRV11 developer docs | `https://on-demand.mobility.ondc.org/`                                                                |
| Domain / Core Version     | `ONDC:TRV11` (Core `2.0.1` / `2.0.0` Metro & Urban Transit)                                           |
| Conformance Testing       | ONDC Pramaan / Workbench                                                                              |
| Auth & Signature Scheme   | Ed25519 request signing (`Authorization: Signature keyId="..."`) + X25519 key lookup in ONDC Registry |

### Public Transaction Flow (`ONDC:TRV11` Metro)

```
MetroAI Mobile (User) -> MetroAI Backend (BAP) -> ONDC Gateway -> Metro Seller NP (BPP / Operator)
```

1. **`/search` -> `/on_search`**: Query routes/stops (`vehicle.category: "METRO"`, `START`/`END` station GPS & station codes).
2. **`/select` -> `/on_select`**: Pick single-journey/return fare quote + breakup (base fare, GST/taxes).
3. **`/init` -> `/on_init`**: Initialize order with passenger details, UPI/payment collector metadata, and settlement terms.
4. **`/confirm` -> `/on_confirm`**: Complete payment authorization; Seller NP returns official AFC QR token (`fulfillment.stops[].authorization.token` with validity window).
5. **`/status` / `/cancel`**: Fetch live gate-entry state (`TICKET_USED`, `ACTIVE`, `EXPIRED`) or cancel/refund per operator policy.

**Critical rule:** MetroAI MUST never synthesize an AFC QR payload locally. QR validity exists **only** after an authorized Seller NP / BSP returns a signed `/on_confirm` token.

---

## 3. Official Paths to Go Live in Production

| Path                                                                  | How it works                                                                                                            | Requirements                                                                                                    | Time to launch            |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------- |
| **Option A — Direct ONDC Buyer NP (`ONDC:TRV11`)**                    | Register MetroAI directly as a Buyer App Participant on ONDC                                                            | Entity KYC, `ONDC_SUBSCRIBER_ID`, Ed25519 + X25519 keys, public HTTPS `/on_*` webhook domain, Pramaan test logs | Medium (weeks)            |
| **Option B — Authorized BSP / TSP Partner API (Recommended fastest)** | Integrate an already-certified ONDC Buyer NP / Metro QR provider (e.g., Setu Metro QR Ticketing or licensed NP partner) | Commercial partner onboarding, merchant UPI/PG settlement & API credentials                                     | Fast (days once approved) |
| **Option C — NCMC (RuPay Transit) + Operator Portal Handoff**         | Zero-backend-ticket option live today via existing AFC gates                                                            | None (user taps physical bank NCMC card at gate or opens official city operator portal)                         | Live today                |

---

## 4. What MetroAI Implements Right Now

1. **Contracts (`@metroai/contracts`)**:
   - `TicketingCapabilitiesDataSchema` & `OndcSearchPreviewDataSchema`
2. **Backend Endpoints (`apps/api/src/modules/ticketing/module.ts`)**:
   - `GET /v1/cities/:cityCode/ticketing/capabilities`: Reports exact readiness per city (`ondc_trv11`, `authorized_bsp`, `official_ncmc`, `official_operator_app`) based on runtime `ONDC_SUBSCRIBER_ID` / `ONDC_BAP_URI` configuration.
   - `POST /v1/cities/:cityCode/ticketing/ondc/search-preview`: Maps verified GTFS origin/destination stations (`code`, `lat`, `lng`) to a standards-compliant `ONDC:TRV11` `/search` envelope without spoofing ticket confirmation (`canIssueTicket: false`, `providerStatus: "credentials_required"` when unconfigured).
3. **Environment Secrets (never commit in git or mobile bundle)**:
   - `ONDC_SUBSCRIBER_ID` (optional)
   - `ONDC_BAP_URI` (optional)
   - `ONDC_GATEWAY_URL` (optional, defaults to staging reference URL)
