# TRACENEST GODMODE INFINITY V10.0 — Engineering & Architecture Report

## 1. System Architecture Overview

TRACENEST preserves all prior product safety, lifecycle, digital passport, cyber SBOM, regulatory monitoring, engineering workbench, and 3D spatial exploration capabilities while introducing bounded multi-agent orchestration, constrained natural-language analytics, maintenance schedule auditing, portfolio data-quality checks, and interoperable Digital Product Passport exports.

### Core Layers
- **Client SPA (`src/`)**: React 19, TypeScript, Vite 8, Tailwind CSS v4, TanStack Query v5, React Router v7, Lazy-loaded Three.js WebGL scenes (`HeroIntelligenceCore3D`, `SpatialDigitalTwinCanvas`), Recharts, and `motion/react`.
- **Express Backend (`server.ts`, `src/server/`)**: REST endpoints protected by session/Firebase Bearer auth (`requireAuth`), RBAC (`requireRole`), Zod input validation, rate limiters (`aiRateLimiter`), and server-only `@google/genai` integration (`src/server/gemini.ts`).
- **Deterministic Domain & V10 Engines (`src/lib/`)**:
  - `matchingEngine.ts`: Deterministic priority-ordered recall matching (`batchNumber` -> `modelNumber` -> `serialNumber`/range -> brand/family similarity) with strict manual-confirmation rules.
  - `horizon.ts`: 17 Horizon agent definitions (`ORCHESTRATOR` + 15 domain specialists + `CYBERSECURITY`), prompt-injection detector (`detectPromptInjection`), GraphRAG context builder, and `planBoundedOrchestration` (`maxStepsCap = 5`).
  - `v10Analytics.ts`: Constrained 8-intent NL query planner/executor (`planAnalyticsQuery`, `executeConstrainedAnalyticsQuery`), per-category maintenance cadence evaluator (`evaluateMaintenanceSchedules`), portfolio data-quality auditor (`auditPortfolioDataQuality`), GS1 Digital Link URI builder (`buildGs1DigitalLinkUri`), Web Crypto SHA-256 digest helper (`computeSha256Hex`), and unsigned W3C VC JSON-LD draft generator (`buildDppInteroperabilityEnvelope`).

## 2. API Contracts Added in V10.0

| Method & Path | Auth & Guardrails | Input | Output |
| :--- | :--- | :--- | :--- |
| `POST /api/horizon/orchestrate` | `aiRateLimiter`, `requireAuth`, product ownership check (`403`), `detectPromptInjection` (`400`) | `{ query, productId?, clientContextText?, clientEvidenceRefs? }` | `{ result: BoundedOrchestratorResult }` (`maxStepsCap: 5`, `requiresHumanConfirmation: true`, conflicts detected, per-step state `completed` or `degraded_deterministic`) |
| `POST /api/analytics/query` | `requireAuth`, owner scoping, `detectPromptInjection` (`400`), optional `classifyAnalyticsIntentWithGemini` enum narrowing | `{ query, optionalProducts?, optionalEvents?, optionalCyberPassports? }` | `{ result: AnalyticsQueryResult }` (typed `AnalyticsQueryPlan` + filtered matching product rows + target routes) |

Additionally, `POST /api/horizon/agents/run` and `POST /api/horizon/agents/pipeline` enrich `CYBERSECURITY` agent invocations with read-only scoped security posture counts (`blockedInjectionCount`, `totalAgentRuns`, and recent scoped audit actions) without exposing raw secrets, PII, or credentials.

## 3. Data Quality, Maintenance & Standards Interoperability

- **Dashboard Portfolio Strip (`DashboardPage.tsx`)**: Computes real Passport Coverage %, Evidence Coverage %, Open/Overdue Maintenance counts, and Data-Quality Issues count (invalid GTIN check digits, leading-zero collisions, duplicate serials, missing model+batch identifiers) directly from authorized Vault, Lifecycle Event, and Cyber Passport records.
- **Maintenance Schedule Audit (`WarrantyOsPage.tsx`)**: Evaluates recommended inspection cadences per product category (`30d` Food, `120d` Fitness, `180d` Electrical/Automotive/Personal Care, `365d` Electronics/Household/Toys/Other) against logged `MAINTENANCE`/`REPAIR` lifecycle events, providing one-click log pre-fill.
- **GS1 Digital Link & Unsigned W3C VC Draft (`ProductDetailsPage.tsx`, `PublicPassportPage.tsx`)**:
  - Normalizes valid 8/12/13/14-digit GTIN barcodes into GS1-14 Digital Link URIs (`https://id.gs1.org/01/{gtin14}/21/{serial}?10={batch}`).
  - Uses browser/runtime Web Crypto `crypto.subtle.digest('SHA-256', ...)` to compute real 64-hex payload integrity hashes.
  - Marks exported W3C Verifiable Credential JSON-LD drafts explicitly as `signingStatus: 'unsigned_export_preview'` and discloses that SHA-256 verifies exported payload integrity only—not legal certification or issuer authenticity.
  - Public passport view (`PublicPassportPage.tsx`) withholds serial numbers, seller details, purchase prices, and notes.

## 4. Security Architecture Summary

- **No Arbitrary Query Execution**: Natural-language analytics queries map exclusively to 8 fixed TypeScript filter predicates (`incomplete_passports`, `expiring_warranties`, `needs_safety_review`, `overdue_maintenance`, `data_quality_issues`, `unverified_cyber_sboms`, `single_source_exposure`, `open_capa_cases`).
- **Owner Isolation & RBAC**: Analytics endpoints strictly filter products, events, BOMs, quality cases, and cyber passports to `ownerId === req.actor.uid` (and enforce product ownership before product-scoped orchestration).
- **Prompt-Injection Defense**: Operator queries pass through `detectPromptInjection` prior to LLM calls or constrained query evaluation; external/untrusted records sent to Gemini remain wrapped inside `<untrusted_data>` tags.
- **No Unattended Writes**: Agent `ORCHESTRATOR` and `CYBERSECURITY` operate strictly read-only; orchestrated runs always require human confirmation (`requiresHumanConfirmation: true`).
- **Server-Side Key Isolation**: `GEMINI_API_KEY` stays strictly on the server; when unset or quota-limited, bounded orchestration and analytics planning degrade gracefully to deterministic GraphRAG and keyword-planned execution.

## 5. Honest Capability Classification

| Classification | Capabilities |
| :--- | :--- |
| **Fully Implemented** | Deterministic recall matching; RBAC & owner-scoped API/Firestore access; bounded 17-agent Horizon orchestration (`<= 5` steps) with `ORCHESTRATOR` & `CYBERSECURITY`; 8-intent constrained NL analytics; portfolio data-quality audit (GTIN checksums, duplicate serials, leading-zero collisions); per-category maintenance cadence audit; GS1 Digital Link URI normalization; genuine Web Crypto SHA-256 integrity hashing & unsigned W3C VC JSON-LD download; interactive 3D hero & product spatial canvases; standalone offline HTML edition (`public/tracenest.html`). |
| **Partially Implemented** | Hybrid Firestore/Express analytics sync (`POST /api/analytics/query` supports authenticated client-passed owner-scoped product/event snapshots when products live in Firestore rather than the Express JSON store); W3C Verifiable Credential export provides canonical JSON-LD + SHA-256 integrity hash (`unsigned_export_preview`) pending external DID/KMS cryptographic signing keys. |
| **Simulated / Experimental** | Lumped thermal battery degradation (`UL 2054`/`UN 38.3` non-certification notice), enclosure convection heat sweep, lifecycle energy/carbon LCA calculators, Sentinel Drift educational physics mini-game, and Horizon `SIMULATOR` scenario plans. |
| **Requires External Credentials / Infrastructure** | Live `@google/genai` LLM narrative synthesis & Deep Research (`GEMINI_API_KEY`); cross-device cloud database & auth (`firebase-applet-config.json` / Firebase project); Google Maps supply-hub explorer (`GOOGLE_MAPS_API_KEY`). |
