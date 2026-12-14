# TRACENEST APEX ∞ — Architecture Audit & Prioritized Implementation Roadmap

**Generated:** 2026-12-05  
**Scope:** Existing codebase audit (Releases 1 & 2), feature overlap mapping, full architectural specification for Domains A–P, candidate technology evaluation, and staged release roadmap.

---

## 1. Existing Module Audit & Feature Overlap Map

| Existing Module / File | Current Capabilities | Overlap with Apex Domains A–P | Extension Strategy (No Duplication) |
| :--- | :--- | :--- | :--- |
| **My Vault & Product Passport** (`Product`, `VaultPage.tsx`, `ProductFormPage.tsx`, `ProductDetailsPage.tsx`) | Consumer product records (`modelNumber`, `serialNumber`, `batchNumber`, `lotNumber`, `barcode`, `collectionName`, `roomLocation`, `seller`, `purchasePrice`, `warrantyStartDate`, `warrantyExpiryDate`), QR sharing (`PublicProductPassport`) | **Domain A (Cyber)**, **Domain D/E (Material/Sustainability)**, **Domain G (Claims)**, **Domain I/K (Field Service/Fleet)**, **Domain M (Knowledge Exchange)** | Keep `Product` as the canonical root entity keyed by `productId`; link Cyber Passports, Material Declarations, Safety Cases, Claims, and Fleet Assets via `productId` foreign keys rather than duplicating product metadata. |
| **Lifecycle Timeline & Recall Action Tracker** (`ProductLifecycleEvent`, `RecallActionRecord`, `WarrantyOsPage.tsx`) | Stages (`PURCHASE`–`DISPOSAL`), recall resolution stages (`ALERT_RECEIVED`–`RESOLUTION_RECORDED`), warranty expiry evaluation (`evaluateWarrantyStatus`) | **Domain G (Claims & Consumer Resolution)**, **Domain H (Consumer Rights)**, **Domain I (Field Service)** | Extend `ProductLifecycleEvent` provenance & stages for service orders and warranty claims; reuse `RecallActionRecord` for manufacturer correspondence & resolution exports. |
| **Recall Radar & Official Sources** (`RecallNotice`, `OfficialSource`, `matchingEngine.ts`, `AdminCommandPage.tsx`) | Deterministic 4-rule matching engine, verification queue (`draft` → `pending_verification` → `verified` → `published`), immutable `AuditLogEntry` | **Domain B (Regulatory Intelligence)**, **Domain C (Safety Case)** | Reuse `OfficialSource` + verification/audit workflow patterns for `RegulatorySource` and `RegulatoryDocument` review & sign-off; never duplicate `RecallNotice` for regulatory obligations. |
| **TrustScan & Knowledge Graph** (`TrustScanPage.tsx`, `SafetyInsightsPage.tsx`, `src/lib/lifecycle.ts`) | Pre-purchase recall probe, BIS/FSSAI lookup links, 2D SVG Knowledge Graph (`product ↔ brand ↔ manufacturer ↔ notice ↔ authority`) | **Domain L (Supply Chain Resilience)**, **Domain D (Material)**, **Domain F (Procurement)** | Extend the graph layout (`buildProductKnowledgeGraph`) with supplier/component/cyber-dependency edges instead of building a separate graph renderer. |
| **AI Intelligence Centre** (`src/server/gemini.ts`, `IntelligencePage.tsx`) | Server-side `@google/genai` (`gemini-4-hydrogen`) JSON-schema extraction & Q&A with explicit human confirmation and provenance | **Domain B (Regulatory draft applicability)**, **Domain F (RFQ comparison)** | Keep all LLM calls strictly server-side with mandatory human review flags (`ai_extracted_pending_review`). Never allow autonomous approvals or compliance determinations. |
| **Auth, RBAC & Data Layer** (`src/server/auth.ts`, `src/server/store.ts`, `src/lib/dataService.ts`, `firestore.rules`) | Signed `HttpOnly` + Bearer session tokens, Firebase Admin ID token verification, `consumer`/`reviewer`/`admin` RBAC, dual-mode Firestore + server persistence | **Domain M (Knowledge Exchange)**, **Domain O (Collaboration)**, **Domain I (Field Service)** | Preserve Eight-Pillar Firestore rules + IDOR ownership checks; introduce scoped grants & additional roles (`technician`, `engineer`, `supplier`) incrementally when those modules ship. |

---

## 2. Domain Architecture Specifications (Domains A–P)

### A. Product Cyber Intelligence (Cyber Passport Studio) — **Priority 1 (Implemented in Release 3)**
- **Business Problem:** Connected consumer electronics and appliances run embedded firmware and third-party libraries whose support windows and manufacturer advisories are opaque to owners and compliance teams.
- **Target Users:** Consumers checking device firmware EoS, product security engineers, compliance reviewers.
- **User Journeys:** Link a Cyber Passport to a Vault product → import CycloneDX/SPDX JSON SBOM or add software components manually → record firmware updates and manufacturer advisories → reviewer verifies advisory/SBOM evidence → monitor EoS dates.
- **Core Capabilities:** Software component registry, CycloneDX/SPDX SBOM JSON parsing, firmware version & update history, manufacturer security advisories with explicit non-testing disclaimer, end-of-support tracking, reviewer verification workflow.
- **Database Models:** `CyberPassport`, `CyberSoftwareComponent`, `CyberAdvisoryRecord`, `FirmwareUpdateRecord`.
- **Backend Services & APIs:** `GET/POST /api/cyber/passports`, `POST /api/cyber/passports/:id/components`, `POST /api/cyber/passports/:id/advisories`, `POST /api/cyber/passports/:id/updates`, `POST /api/cyber/sbom/parse`, `POST /api/admin/cyber/:id/review`.
- **Frontend Interfaces:** `/cyber` (Cyber Passport Studio) + summary link inside `/vault/:id`.
- **Permissions:** Owner read/write on personal product cyber passports; `reviewer`/`admin` verification decision; unauthenticated access blocked.
- **External Dependencies:** None required beyond deterministic TypeScript CycloneDX 1.4+/SPDX 2.x JSON parsers.
- **Integration Requirements:** Foreign key `productId` to Vault `Product`; audit logging on verification decisions.
- **Test Cases:** SBOM JSON parsing (valid CycloneDX, SPDX, malformed JSON rejection), cross-user IDOR 403 block, EoS expiry evaluation, reviewer approval gate.
- **Completion Criteria:** Full dual-mode persistence, Firestore rules validated via ESLint, unit + API tests passing, verified in headless browser.

### B. Regulatory Intelligence (Regulatory Command) — **Priority 2 (Implemented in Release 3)**
- **Business Problem:** Product teams and safety analysts must track evolving regulations across jurisdictions (BIS, FSSAI, EU GPSR, EU CRA, US CPSC) and map obligations to product categories without losing auditability.
- **Target Users:** Regulatory reviewers, compliance admins, product managers.
- **User Journeys:** Register regulatory sources → publish versioned regulation documents → compare clause changes across versions (`v1` vs `v2` diff) → track category-mapped obligations on compliance calendar → optionally run AI draft applicability assessment (`ai_extracted_pending_review`) → qualified human reviewer approves or supersedes.
- **Core Capabilities:** Source registry, jurisdiction & category mapping, version history, deterministic line/clause diff comparison, obligation tracker & due-date calendar, approval workflow, Gemini draft applicability helper.
- **Database Models:** `RegulatorySource`, `RegulatoryDocument` (with `versions[]`), `RegulatoryObligation`.
- **Backend Services & APIs:** `GET /api/regulatory/sources`, `GET/POST /api/regulatory/documents`, `POST /api/regulatory/documents/:id/versions`, `POST /api/regulatory/documents/:id/review`, `GET/POST /api/regulatory/obligations`, `PATCH /api/regulatory/obligations/:id`, `POST /api/ai/regulatory-assess`.
- **Frontend Interfaces:** `/regulatory` (Regulatory Command: Obligation Tracker, Compliance Calendar, Version Diff Comparison, AI Draft Assessment Panel).
- **Permissions:** Published approved regulations readable by authenticated users; creation/versioning/review gated to `reviewer` and `admin`.
- **External Dependencies:** `@google/genai` server-side only (`gemini-4-hydrogen`).
- **Integration Requirements:** Reuses `PRODUCT_CATEGORIES`, `OfficialSource` patterns, and `AuditLogEntry`.
- **Test Cases:** Non-reviewer blocked (`403`) from approving regulations, deterministic version diff output, obligation status transition & overdue detection.
- **Completion Criteria:** End-to-end API, Firestore rules, Gemini draft flow (human-gated), tests, and UI verification passing.

### C. Product Safety Case Builder (Priority 3)
- **Business Problem:** Safety arguments, hazard analyses, and test evidence live in disconnected spreadsheets without traceability.
- **Target Users:** Safety engineers, compliance leads, external auditors (read-only).
- **User Journeys:** Create safety case → map hazards & controls → build Claims → Arguments → Evidence tree → identify evidence gaps → submit for engineering review.
- **Core Capabilities:** GSN-style structured claims/arguments/evidence, hazard register, mitigation controls, gap detection, immutable revision history, non-certification disclaimer.
- **Database Models:** `SafetyCase`, `SafetyClaim`, `HazardRecord`, `EvidenceArtifact`.
- **Backend Services & APIs:** `/api/safety-cases/*` CRUD, gap analyzer, `/review` workflow.
- **Frontend Interfaces:** `/safety-cases` (Safety Case Canvas).
- **Permissions:** Engineering/reviewer write; admin approval; strict non-certification notice.
- **External Dependencies & Integration:** Links to `Product` and `RegulatoryObligation`.
- **Test Cases & Completion Criteria:** Gap detection unit tests, revision immutability, RBAC enforcement.

### D. Material Intelligence & E. Sustainability Intelligence (Priorities 4 & 7)
- **Business Problem:** Disjointed BOM material declarations, RoHS/REACH substance tracking, repairability scores, and opaque carbon/LCA claims.
- **Target Users:** Materials engineers, sustainability analysts, procurement.
- **User Journeys:** Declare component materials & recycled percentages → attach supplier evidence → compute transparent carbon/LCA estimate displaying methodology, emission factors, and boundaries → compare two material scenarios.
- **Database Models:** `MaterialDeclaration`, `ComponentMaterial`, `SustainabilityAssessment` (with `methodology`, `assumptions[]`, `systemBoundary`).
- **Backend & APIs:** `/api/materials/*`, `/api/sustainability/*` scenario comparator.
- **Frontend Interfaces:** `/materials` (Material Universe) & `/sustainability` (Sustainability Lab).
- **Permissions:** Supplier/engineer submission; reviewer verification; public summary strictly methodology-disclosed.
- **Test Cases & Completion Criteria:** Rejects LCA outputs lacking `methodology` or `boundaries`; deterministic scenario delta tests.

### F. Procurement and Supplier Intelligence (Priority 6)
- **Business Problem:** RFQ evaluations, supplier qualifications, and component alternatives lack audit trails linking back to regulatory and safety requirements.
- **Target Users:** Procurement managers, supplier quality engineers.
- **User Journeys:** Maintain supplier profiles & qualification status → issue RFQ linked to product specifications → use Gemini AI to extract/compare supplier quotes (`ai_extracted_pending_review`) → human approval workflow (AI never executes purchases).
- **Database Models:** `SupplierProfile`, `RfqRecord`, `SupplierProposal`, `QualificationRecord`.
- **Backend & APIs:** `/api/procurement/*`, `/api/ai/compare-proposals`.
- **Frontend Interfaces:** `/procurement` (Procurement Cockpit).
- **Permissions:** Procurement/admin approval; supplier read/submit limited to own RFQs.
- **Test Cases & Completion Criteria:** Enforces human sign-off on vendor selection; IDOR isolation between competing suppliers.

### G. Insurance & Claims Intelligence and H. Consumer Rights & Resolution Centre (Priority 8)
- **Business Problem:** Consumers struggle to assemble receipts, warranty terms, recall notices, and incident photos into coherent insurance or seller claims.
- **Target Users:** Consumers, claims coordinators.
- **User Journeys:** Open incident/claim dossier from a Vault product → attach policy/invoice/timeline events → log seller communications → export structured claim packet with explicit non-legal-guarantee disclosure.
- **Database Models:** `InsurancePolicy`, `ClaimDossier`, `SellerCommunication`.
- **Backend & APIs:** `/api/claims/*`, dossier packet export endpoint.
- **Frontend Interfaces:** `/claims` (Claims Centre).
- **Permissions:** Strict owner-only access (`ownerId == uid`).
- **Test Cases & Completion Criteria:** Owner isolation tests, sanitized export verification, non-guarantee disclaimer checks.

### I. Field Service Intelligence & K. Global Fleet Intelligence (Priorities 5 & 9)
- **Business Problem:** Technicians and fleet managers need barcode/QR scanning, offline-capable maintenance logs, asset assignments, and lifecycle cost tracking with strict customer location privacy.
- **Target Users:** Field technicians, fleet operations managers.
- **User Journeys:** Scan asset QR → queue offline service record when disconnected → sync maintenance/repair event → monitor fleet utilization and lifecycle cost per asset.
- **Database Models:** `ServiceOrder`, `FleetAsset`, `AssetAssignment`, `OfflineSyncQueueItem`.
- **Backend & APIs:** `/api/field-service/*`, `/api/fleet/*` with technician/site scope checks.
- **Frontend Interfaces:** `/field-service` (Field Service Mobile) & `/fleet` (Fleet Command).
- **Permissions:** Strict technician-to-assigned-order authorization; location PII masked unless authorized.
- **Test Cases & Completion Criteria:** Offline queue idempotency key test; unauthorized technician location read returns `403`.

### J. Product Research & Test Lab and N. Product Design Feedback Loop (Follow-on Engineering Modules)
- **Business Problem:** Lab test failures and field/recall defect trends rarely feed directly back into next-gen engineering revisions.
- **Target Users:** QA/test engineers, product designers.
- **User Journeys:** Record lab test protocol & pass/fail evidence → correlate field repairs/recalls → open design feedback ticket linked to `SafetyCase`.
- **Database Models:** `LabTestRun`, `DesignFeedbackItem`.
- **Backend & APIs:** `/api/test-lab/*`, `/api/design-feedback/*`.
- **Frontend Interfaces:** `/test-lab` (Test Lab Studio), `/engineering-feedback` (Engineering Feedback).

### L. Supply Chain Resilience (Priority 11)
- **Business Problem:** Single-source component bottlenecks and shipping disruptions require dependency mapping and freshness-aware scenario modeling.
- **Target Users:** Supply chain risk analysts, operations leads.
- **User Journeys:** Map product → component → tier-1/tier-2 suppliers → record disruption alert → run deterministic impact simulation displaying data freshness & uncertainty.
- **Database Models:** `SupplyDependencyEdge`, `ShipmentEvent`, `DisruptionAdvisory`.
- **Backend & APIs:** `/api/supply-resilience/*`.
- **Frontend Interfaces:** `/supply-resilience` (Supply Resilience Map extending existing SVG graph renderer).

### M. Product Knowledge Exchange & P. Product Data Marketplace (Priority 12)
- **Business Problem:** Sharing verified product passports, SBOM summaries, and compliance proofs with partners requires expiring grants, signed webhooks, and audit trails without leaking confidential data.
- **Target Users:** Enterprise data stewards, authorized external API consumers.
- **User Journeys:** Create scoped, expiring `DataShareGrant` → issue signed HMAC webhook deliveries → inspect exchange access logs → revoke immediately.
- **Database Models:** `DataExchangeGrant`, `WebhookSubscription`, `ExchangeAccessLog`.
- **Backend & APIs:** `/api/exchange/grants`, `/api/exchange/webhooks`, `/api/exchange/v1/passports/:id`.
- **Frontend Interfaces:** `/data-exchange` (Data Exchange Hub).

### O. Advanced Collaboration Environment (Priority 10)
- **Business Problem:** Cross-functional engineering and compliance reviews need threaded comments, `@mentions`, document review checklists, and live co-editing.
- **Target Users:** All authenticated workspace collaborators.
- **User Journeys:** Open shared review workspace → post anchored annotation/comment → mention reviewer → track task completion & document approvals.
- **Database Models:** `WorkspaceThread`, `ReviewAnnotation`, `WorkspaceTask`.
- **Backend & APIs:** `/api/collaboration/*`.
- **Frontend Interfaces:** `/collaboration` (Collaboration Arena).

---

## 3. Candidate Technology Evaluation (§13)

| Technology | 1. Requirement Solved | 2. Why Existing Stack Is Insufficient | 3. Operational Complexity | 4. Security Implications | 5. Cost | 6. Testing Requirements | 7. Failure & Fallback Behavior |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **CycloneDX / SPDX JSON Schemas** | Standard machine-readable SBOM ingestion | Custom ad-hoc JSON misses standard component fields (`bomFormat`, `components`, `packages`, `purl`) | **Zero** — pure TypeScript schema parser in `src/lib/apex.ts` | Reject malformed/oversized payloads via Zod; treat SBOM claims as vendor/user-supplied until reviewed | $0 | Unit tests for CycloneDX 1.4+, SPDX 2.x, invalid JSON | Fall back to manual software component entry |
| **PostGIS** | Spatial queries (geofenced fleet assets, regional recalls) | Firestore & JSON store lack polygon/distance indexing | Medium–High (managed Postgres + PostGIS extension) | Strict location RBAC + coordinate precision rounding | Managed DB tier | Spatial bounding-box & RBAC leak tests | Coarse region/country text filter in Firestore |
| **TimescaleDB** | High-frequency fleet telemetry & sensor utilization | Firestore write costs & query limits degrade at high Hz | High (hypertable retention, compression policies) | Device mTLS / ingestion token isolation | Managed DB tier | Load & retention rollover tests | Downsampled hourly/daily summary documents |
| **Temporal** | Long-running multi-day procurement/recall workflows | Express request handlers are stateless and ephemeral | High (Temporal server + workers + persistence) | Signed workflow payloads, worker IAM isolation | Cloud/self-hosted | Replay & compensation workflow tests | Explicit state-machine timestamps in DB + cron recheck |
| **Yjs** | Conflict-free live collaborative editing | Standard REST PATCH overwrites concurrent edits | Medium (WebSocket sync server + snapshot store) | Room-level JWT auth & CRDT size caps | Minimal WS server | Multi-client convergence tests | Last-writer-wins optimistic lock with version warning |
| **OpenTelemetry** | Distributed tracing across API, AI & workers | `console.log` lacks cross-service trace correlation | Low–Medium (OTel collector/exporter) | Redact PII/Authorization headers from spans | Collector storage | Span emission & PII scrubbing assertions | Structured local JSON logging |
| **Open Policy Agent (OPA)** | Externalized ABAC across multi-org Data Exchange | Hardcoded TypeScript helpers get complex at 12+ roles | Medium (OPA sidecar / WASM bundle) | Policy bundle integrity verification | $0 OSS | Rego unit tests (`opa test`) | Deny-by-default server RBAC middleware |
| **Keycloak** | Enterprise SSO / OIDC / SAML federation | Firebase Auth + local scrypt tokens cover consumer/demo flows only | High (IdP cluster, realms, backups) | Token validation, PKCE, session revocation | Infra hosting | OIDC mock integration tests | Firebase Auth + local HMAC sessions |
| **Eclipse Ditto / OPC UA / MQTT** | Industrial IoT digital twins & shop-floor telemetry | HTTP REST is unsuitable for constrained device telemetry | High (broker + twin sync + protocol bridges) | Device certs, topic ACLs, payload validation | Broker infra | Broker reconnect & ACL tests | Manual firmware/telemetry CSV/JSON upload |
| **Apache Tika** | Multi-format binary parsing (DOCX, XLSX, legacy PDFs) | Gemini multimodal handles PDF/images up to 6 MB cleanly | Medium (JVM sidecar service) | Sandboxed container to mitigate parser CVEs | Sidecar RAM/CPU | Malformed file fuzz tests | Text paste + Gemini PDF/image extraction |
| **DuckDB / ClickHouse** | Analytical OLAP across carbon LCA & fleet history | Row-oriented Firestore isn't suited for large aggregations | Low (embedded DuckDB) / High (ClickHouse cluster) | Read-only tenant-scoped query views | $0 (DuckDB) / Cluster | Tenant isolation query tests | In-memory JS aggregation for <10k records |

**Immediate Decision:** Adopt **CycloneDX / SPDX JSON schema support natively in pure TypeScript** for Release 3 with zero new infrastructure dependencies, and defer heavy distributed infra (`PostGIS`, `TimescaleDB`, `Temporal`, `Yjs`, `OPA`, `Keycloak`, `ClickHouse`) until their respective domain releases warrant dedicated provisioning.

---

## 4. Prioritized Staged Implementation Roadmap (§14)

1. **Release 3 (Current): Product Cyber Passport & Regulatory Intelligence** — Cyber Passport Studio (`/cyber`), SBOM CycloneDX/SPDX parser, firmware/EoS/advisory registry, Regulatory Command (`/regulatory`), version clause diffing, obligation calendar, Gemini draft applicability assessment.
2. **Release 4: Safety Case Management & Material Intelligence** — Safety Case Canvas (`/safety-cases`), GSN Claims/Arguments/Evidence + gap detection, Material Universe (`/materials`).
3. **Release 5: Field Service Operations & Procurement Intelligence** — Field Service Mobile (`/field-service`) with offline queue & technician scoping, Procurement Cockpit (`/procurement`).
4. **Release 6: Sustainability Intelligence & Claims/Resolution Centre** — Sustainability Lab (`/sustainability`) with boundary-transparent LCA/carbon comparisons, Claims Centre (`/claims`).
5. **Release 7: Global Fleet Intelligence & Collaborative Engineering** — Fleet Command (`/fleet`), Collaboration Arena (`/collaboration`) with threads, mentions, and approvals.
6. **Release 8: Supply Chain Resilience & Product Knowledge Exchange** — Supply Resilience Map (`/supply-resilience`), Data Exchange Hub (`/data-exchange`) with expiring grants & signed webhooks.
