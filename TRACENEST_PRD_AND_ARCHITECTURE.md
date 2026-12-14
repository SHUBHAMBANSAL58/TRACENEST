# TRACENEST — Product Requirements, Architecture, Data Lifecycle & Operations

> **Repository Grounding Notice**: Every route, schema, environment variable, and runtime boundary documented here matches the verified implementation in `server.ts`, `src/`, `firestore.rules`, `firebase-blueprint.json`, and `public/tracenest.html`.

---

## 1. Product Requirements Document (PRD — Phase 17)

### 1.1 Problem Statement
Product safety recalls and defect advisories are fragmented across regulatory portals (BIS, FSSAI, CPSC, EU Safety Gate) and manufacturer bulletins, while consumers and engineering teams frequently misplace purchase receipts, model plates, batch numbers, and warranty expiry dates. As a result, affected products continue operating undetected—and conversely, ungrounded AI guesses about recalls can cause false alarms or dangerous false reassurance.

### 1.2 Target Personas
1. **Consumer Vault Owner (`consumer` / `user`)**: Registers owned appliances, electronics, and household goods; scans labels/QR tags; monitors warranty expiration; tracks deterministic recall matches; generates privacy-sanitized public Digital Product Passports.
2. **Product Reviewer / Compliance Engineer (`reviewer`)**: Reviews submitted recall notices against official authority URLs before publication, audits Cyber SBOMs, manages BOM/ECO impact graphs, and verifies lab/compliance evidence.
3. **Platform Administrator (`admin`)**: Manages notice publication/rejection, user roles (`consumer | reviewer | admin`), system-wide verification queues, and immutable audit logs.

### 1.3 Core & Supporting Features
- **Deterministic Identifier Matching (`src/lib/matchingEngine.ts`)**: Rule-based evaluation prioritizing `batchNumber`/`lotNumber` → `modelNumber` → `serialNumber`/range → `brand` + family similarity, cleanly separating `confirmed_match`, `potential_match`, and `no_match`.
- **Recall Radar & Human Verification Gate (`/radar`, `/admin`)**: Draft notices remain hidden from consumers until verified against a source URL and explicitly published by an authorized reviewer/admin.
- **Personal Product Vault & Quick-Action Drawer (`/vault`, `/dashboard`)**: Full CRUD inventory, bulk CSV/JSON/CycloneDX/SPDX import with undo, one-click rapid Digital Product Passport + QR generation, and scoped instant safety scans.
- **Analytics & Spatial Intelligence (`/dashboard`, `/insights`, `/supply-chain`, `/omniverse`, `/titan`, `/horizon`)**: Product Recall Trends Over Time (`6M`/`12M`/`24M` + CSV export), Category Recall Risk Distribution, Spring-Physics & Harmonic-Pulse Trust Network (`EvidenceTrustGraph`) and 3D Product Galaxy (`KnowledgeGalaxy3D`).
- **Server-Side Gemini AI & Live Voice (`/intelligence`, `server.ts`, `src/server/liveWs.ts`)**: Grounded notice Q&A, label extraction awaiting user confirmation, evidence-cited Investigation Report dossiers, semantic search, and authenticated WebSocket audio streaming—all isolated server-side with prompt-injection screening and magic-byte upload checks.
- **Standalone Offline Edition (`public/tracenest.html`)**: Zero-dependency HTML5 + Vanilla JS single-file edition running purely in `localStorage`.

### 1.4 Explicit Out-of-Scope Boundaries
- TRACENEST is **not** a government regulatory or laboratory certification authority (does not issue BIS, CPSC, CE, or FCC approvals).
- Procedural 3D spatial twin primitives (`HeroIntelligenceCore3D`, `SpatialDigitalTwinCanvas`) are architectural/status visualizations, not certified mechanical STEP/IGES CAD assemblies.
- AI never auto-publishes recall notices or auto-mutates confirmed recall classifications without deterministic rules or human confirmation.

### 1.5 Key User Flows
1. **Register & Detect Recall**: Sign in (or launch Demo Consumer Vault) → Register Product (or bulk import via Quick-Action Drawer) → `evaluateProductMatch()` evaluates identifiers against published notices → Dashboard KPIs, Recall Trend/Category charts, and Notifications update immediately.
2. **Verify & Publish Notice**: Reviewer/Admin drafts or edits notice in `/admin` with official `sourceUrl` → Verifies & publishes notice → Deterministic matching runs across monitored products → Immutable entry written to `/auditLogs`.
3. **Inspect Evidence Provenance & Generate Dossier**: Open `/supply-chain?tab=evidence` or Product Galaxy → Select node in Trust Graph to inspect `verified` vs `unverified` vs `missing_evidence` provenance → Pin entities into Investigation Tray → Generate cited dossier in `/intelligence?tab=reports`.
4. **Unknown URL Recovery**: Navigate to an invalid path → Branded `NotFoundPage` renders with `noindex, nofollow` metadata and one-click recovery links.

---

## 2. Data Lifecycle & Privacy (Phase 19)

| Data Stage | Mechanism & Rules |
| --- | --- |
| **Creation & Validation** | Client forms + server Zod schemas (`server.ts`) enforce field lengths, identifier formats, URL protocol allowlists (`http:` / `https:`), and magic-byte header validation on media/document uploads. |
| **Storage & Isolation** | Firebase users store private collections under `/users/{userId}/products`, `/matches`, `/notifications`, `/private` (`firestore.rules` enforces `request.auth.uid == userId && email_verified == true` or verified admin). API/Demo sessions persist in `src/server/store.ts`. |
| **Updating & Matching** | Editing identifiers (`modelNumber`, `batchNumber`, `serialNumber`) triggers deterministic re-evaluation, updates `updatedAt`, and reconciles deduplicated notifications. |
| **Deletion** | Owner deletion removes the product record and linked matches/notifications via owner-verified endpoints or `firestore.rules`. Audit logs (`/auditLogs`) are append-only (`allow update, delete: if false`). |
| **Public Sharing & Minimization** | Digital Product Passports (`/passport/:shareId`) apply explicit `PassportShareSettings` toggles (`showModelNumber`, `showBatchNumber`, `showWarrantyStatus`, `showSafetyStatus`, `showCategoryAndRoom`) so private notes, receipts, and owner identity are stripped before public rendering. |
| **Search Crawl Privacy** | `RouteMetadataManager` applies `noindex, nofollow` on `/dashboard`, `/vault/*`, `/admin*`, `/login`, `/register`, `/passport/*`, and unknown `404` routes, reinforced by `public/robots.txt`. |

---

## 3. API & Integration Failure Matrix (Phase 20)

| Service / Endpoint | Expected Normal Behavior | Failure / Unconfigured Behavior | User Recovery Path |
| --- | --- | --- | --- |
| **`POST /api/ai/*` (Gemini Text / Doc / Media)** | Executes `@google/genai` server-side with `GEMINI_API_KEY`, prompt-injection filter (`detectPromptInjection`), Zod validation, and MIME magic-byte check. | Missing key or quota error triggers deterministic grounded local synthesis (for text/search/reports) or returns clean `400`/`503` JSON with setup guidance—never leaks secrets or raw stack traces. | View grounded summary; set `GEMINI_API_KEY` in environment secrets if full generative synthesis is desired. |
| **`WS /ws/live` (Live Voice Audio)** | Authenticates token during HTTP upgrade (`parseActorFromToken`), enforces allowlisted `Origin` and `512 KB` frame cap, proxies bidirectional audio to Gemini Live. | Invalid/missing auth rejects with `401`; non-allowlisted `Origin` rejects with `403`; unconfigured Gemini key closes socket cleanly (`1011`). | Sign in with an active session and ensure `GEMINI_API_KEY` is configured. |
| **Firebase Auth & Cloud Firestore** | Signed-in verified Google/Email users persist collections directly under `/users/{uid}/...` governed by `firestore.rules`. | When unauthenticated or in Demo Mode, workspace runs cleanly against Express JSON store (`/api/*`) without throwing broken Firebase permission errors. | Sign in or click `Demo Consumer Vault` / `Demo Admin`. |
| **Google Maps (`/maps`)** | Renders interactive facility & supply corridor map using `VITE_GOOGLE_MAPS_API_KEY`; handles `gmp-quota-exceeded` banner gracefully. | If key missing or quota exceeded, displays explicit fallback state and dismissible quota notice without crashing route. | Inspect coordinate table or supply a valid Maps key. |
| **Google Chat (`/chat`), Twilio SMS, Resend / SMTP Email** | Dispatches notifications when user grants Google Workspace OAuth or server env credentials exist. | `evaluateOptionalNotificationIntegrations()` reports `Not Configured` cleanly (`200 { configured: false, delivered: false }`) rather than faking delivery; upstream errors return `502`. | Configure optional credentials in secrets or rely on in-app notifications. |
| **Malformed Input / Wrong Auth / Unknown API** | JSON validation via Zod; RBAC checks (`requireAuth`, `requirePrivileged`). | Malformed JSON -> `400`; payload > limit -> `413`; unauthenticated -> `401`; cross-user IDOR or CSRF origin mismatch -> `403`; unknown `/api/*` -> `404 JSON`. | Clear client inline alert (`role="alert"`) guides correction without losing form state. |

---

## 4. Observability, Health Checks & Diagnostics (Phase 21)

- **Health Endpoint (`GET /api/health`)**: Returns `{ status: 'ok', service: 'tracenest-api', timestamp, uptimeSec, storageMode, geminiConfigured, integrations }`—verifying process liveness, storage mode (`firestore-paired` vs `local-json`), AI availability, and notification gateway readiness without exposing sensitive env secrets.
- **Integration Status (`GET /api/integrations/status`)**: Reports safe configuration readiness for Twilio, Resend, and SMTP gateways.
- **Client Crash Containment (`src/components/ErrorBoundary.tsx`)**: Catches uncaught React tree errors, logs once cleanly to console, preserves stored records, and presents a `Return to Home` action.
- **Safe Server Logging**: Avoids logging bearer tokens, passwords, session cookies, or private prompts; returns generic sanitized `500 Internal server error.` payloads to callers on unexpected faults.

---

## 5. Release, Environment & Rollback Checklist (Phase 22)

### Pre-Release Verification Gate
1. `npm run lint` (`tsc --noEmit`) → `0` TypeScript errors.
2. `npm test` → All unit & API integration tests pass (`183 / 183`).
3. `npx eslint firestore.rules` → `0` rule or lint violations.
4. `npm run build` → Clean Vite build (`dist/` contains `index.html`, `robots.txt`, `tracenest.html`, `src/assets/`, split vendor chunks).
5. Headless browser verification (`playwright-cli`) across desktop (`1440x900`) and mobile (`390x844`): `0` console/page errors and `0` horizontal overflow.

### Environment Variables Summary (`.env.example`)
- Required for AI features: `GEMINI_API_KEY` (server-side only).
- Optional runtime/features: `APP_URL`, `SESSION_SECRET`, `ALLOW_DEMO_MODE`, `ADMIN_EMAIL`, `VITE_GOOGLE_MAPS_API_KEY`, `TWILIO_*`, `RESEND_API_KEY`, `ALERT_FROM_EMAIL`, `SMTP_*`.

### Rollback Plan
1. Code/Container: Re-deploy prior known-good git commit tag + `dist/` production bundle and restart `npm start` (`tsx server.ts`).
2. Firestore Rules: Never weaken rules as a hotfix; if a rule change causes false rejections, revert `firestore.rules` to the previously audited commit, re-run `npx eslint firestore.rules`, and redeploy rules.
3. Client Cache: Hash-versioned Vite `dist/assets/*.js` filenames allow instant cache-busted cutover on rollback.

---

## 6. Architecture Decision Record (ADR) Log (Phase 25)

| ID | Decision | Alternatives Considered | Why Chosen & Tradeoff |
| --- | --- | --- | --- |
| **ADR-01** | **Deterministic Rule Matching (`matchingEngine.ts`) instead of LLM recall classification** | LLM semantic classification per product | **Chosen**: Recall safety requires auditable exact identifier hierarchy (`batch > model > serial > brand`) and zero hallucinated passes. **Tradeoff**: Requires structured fields or user-confirmed label extraction, mitigated by Potential Match visual prompts. |
| **ADR-02** | **Dual Persistence (Firestore for verified Google/Email accounts + Express JSON store for local/Demo API mode)** | Firestore-only (blocks offline/demo testing) or SQLite-only | **Chosen**: Preserves hardened `firestore.rules` multi-tenant RBAC in production while enabling deterministic `node:test` API suites and instant Demo Consumer/Admin onboarding without external DB setup. **Tradeoff**: Must maintain parity between `dataService.ts` and `server.ts`. |
| **ADR-03** | **Server-Side AI Proxy + Magic-Byte Upload Verification (`server.ts`, `liveWs.ts`)** | Client-side Gemini calls or extension-only upload checks | **Chosen**: Protects `GEMINI_API_KEY`, enforces auth/origin checks on `/ws/live`, and stops active-script SVG or spoofed image uploads before touching `@google/genai`. **Tradeoff**: Requires WebSocket/proxy hop for Live Audio. |
| **ADR-04** | **Code-Split Lazy Routes (`React.lazy`) + Manual Vendor Chunks (`vite.config.ts`)** | Single monolithic Vite bundle | **Chosen**: Trims initial `index` JS entry payload by ~66% (`~814 KB -> ~279 KB`) so Landing and Auth load rapidly while heavy 3D/Chart/Export chunks stream on demand. |
| **ADR-05** | **Hardware vs Software-WebGL Budget Adaptation (`omegaVisuals.ts`, `KnowledgeGalaxy3D.tsx`)** | Fixed 60fps Three.js loop everywhere | **Chosen**: SwiftShader/headless CPU rendering stalls under unconstrained `requestAnimationFrame` loops; `isSoftwareGl` switches cleanly to on-demand `afterDraw()` pacing without altering visuals on hardware GPUs. |
