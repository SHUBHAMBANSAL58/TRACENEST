# TRACENEST V11.0 — THE SINGULARITY PROJECT ∞
## Architecture Specification, Forensic Audit, Preservation Report & Governance Ledger

**Platform Classification:** AI-Native Product Lifecycle, Safety Recall & Digital Product Passport Intelligence Operating System  
**Firebase Project:** `molten-gradient-rbvhw` (Firestore Database: `ai-studio-283668f9-fe90-4bb1-97d8-84be1af5f3f3`)  
**Document Scope:** Complete engineering ledger reflecting verified code state, runtime telemetry, and explicit boundary disclosures without fabrication.

---

## 1. Executive Overview & Preservation Report

TRACENEST V11.0 unifies 27 interactive application routes, deterministic safety recall matching, 17-dimension Digital Product Passports (DPPs), multi-level Engineering BOM/MBSE/ECO management, CycloneDX/SPDX Cyber Passports, a 20-agent bounded Horizon Council, 3D WebGL Digital Twin & Knowledge Galaxy scenes, and hardware-aware performance profiles under one cohesive codebase.

### Preservation Verification Summary
All pre-existing working routes, authentication paths, RBAC guards, Horizon V30 engines, Titan Singularity labs, Omniverse Digital Thread tools, TrustScan pre-purchase screening, and optional notification integrations remain intact and green:
- **Routes Preserved:** All 27 page modules in `src/pages/` (`/`, `/dashboard`, `/vault`, `/vault/new`, `/vault/:id`, `/vault/:id/edit`, `/radar`, `/radar/:id`, `/trustscan`, `/passport/:shareId`, `/intelligence`, `/cyber`, `/regulatory`, `/engineering`, `/supply-chain`, `/maps`, `/horizon`, `/worlds`, `/omniverse`, `/titan`, `/warranty`, `/insights`, `/notifications`, `/chat`, `/settings`, `/game`, `/admin/*`).
- **Horizon V30 Preserved:** 3D Spatial Digital Twin Studio, Thermal & Mechanical Stress Simulators (`SIMULATED`), GTIN Forensics, 7-stage Workflows with mandatory `human_approval`, Entity Resolution & Ontology, and 20 Horizon Agents (`HORIZON_AGENTS`).
- **TrustScan Preserved & Deepened:** Pre-purchase recall matcher, missing-identifier disclosure, BIS/FSSAI portal directory, 3-way Vault comparison table, plus new **Vault Portfolio & GTIN Check-Digit Cross-Check**.
- **Optional Integrations Preserved:** `TWILIO_*`, `RESEND_API_KEY`, and `SMTP_*` remain strictly optional; startup never requires them, and Settings / `/api/integrations/status` display `"Not Configured"` when unset.

---

## 2. Module-by-Module Forensic Audit Classification

Each module below is classified strictly according to its verified runtime backing:

| Route / Module | Primary Engine / Backing | Classification | Verified Details & Disclosures |
| :--- | :--- | :--- | :--- |
| `/` (`LandingPage.tsx`) | Public showcase + 3D preview | `FULLY_IMPLEMENTED` | Links live auth, Radar, TrustScan, and Command workspaces. |
| `/login`, `/register`, `/forgot-password` (`AuthPages.tsx`) | Firebase Auth + Express API HMAC/demo fallback | `FULLY_IMPLEMENTED` | Supports Firebase Auth, session cookie API auth, and non-privileged demo session. |
| `/dashboard` (`DashboardPage.tsx`) | Vault telemetry, Predictive Risk Forecasting (Recharts), Infinity Reactor (Three.js), Floating Batch Scanner | `FULLY_IMPLEMENTED` | Real user portfolio metrics, CSV/PDF forecast export, live customizable layout preferences. |
| `/vault` (`VaultPage.tsx`), `/vault/new`, `/vault/:id/edit` | Firestore / API CRUD + Batch QR Avery PDF + CSV import/export + Camera/Mock Barcode Scanner | `FULLY_IMPLEMENTED` | Supports single & multi-item batch intake, GTIN check-digit warnings, and bulk Avery sticker PDFs. |
| `/vault/:id` (`ProductDetailsPage.tsx`, `ProductUniverseTabs.tsx`) | 17-Dimension Product Dossier + 7-Mode Spatial Twin + `singularityV11.ts` | `FULLY_IMPLEMENTED` | Expanded to **17 tabs** adding `Manufacturers` and `Sustainability`, plus **Passport Completeness Breakdown** & **8-stage Digital Thread Explorer**. |
| `/radar`, `/radar/:id` (`RecallRadarPage.tsx`, `NoticeDetailsPage.tsx`) | Published verified notices + seeded notices (`isSeedData: true`) + `/api/ai/explain-notice` | `FULLY_IMPLEMENTED` | Official source URLs preserved; AI plain-language explanations labeled separately from official bulletin text. |
| `/trustscan` (`TrustScanPage.tsx`) | `/api/trustscan/check` + `singularityV11.ts` (`evaluateTrustScanVaultContext`) | `FULLY_IMPLEMENTED` | Deterministic notice scan, GS1 GTIN check-digit check, Vault twin cross-check, and 3-product comparison table. |
| `/passport/:shareId` (`PublicPassportPage.tsx`) | Redacted public Digital Product Passport view | `FULLY_IMPLEMENTED` | Never exposes private serial numbers, seller, price, or owner notes; supports revocable share IDs. |
| `/cyber` (`CyberPassportPage.tsx`) | CycloneDX / SPDX JSON parser, firmware & advisory log, `evaluateCyberPassportReadiness` | `FULLY_IMPLEMENTED` | Explicit non-certification notice; readiness checklist tracks documentation completeness only. |
| `/regulatory` (`RegulatoryCommandPage.tsx`) | EU ESPR / BIS / CRA obligations, clauses, reviewer sign-off, Gemini obligation draft | `FULLY_IMPLEMENTED` | AI drafts marked `ai_extracted_pending_review` requiring human sign-off. |
| `/engineering` (`EngineeringWorkbenchPage.tsx`) | MBSE Requirements, Multi-level BOM, ECOs, MBSE Interface Matrix, Configuration Baselines, ADRs | `FULLY_IMPLEMENTED` | Includes `Requirements`, `BOM`, `ECO`, and mock barcode batch workbench. |
| `/supply-chain` (`SupplyChainControlTowerPage.tsx`) | `godmode.ts` (`buildSupplierIntelligenceNetwork`, `buildEvidenceVaultAudit`, `simulateSupplierDisruption`) | `PARTIALLY_IMPLEMENTED` | Cross-tier BOM/SBOM aggregation & contradiction rules are real; **Disruption Blast Simulator** is deterministic traversal (`SIMULATED`), not live freight/ERP telemetry. |
| `/maps` (`GeoMapsPage.tsx`) | `@vis.gl/react-google-maps` + Firestore synced Map Hubs + quota listener | `INTEGRATION_READY` | Requires `VITE_GOOGLE_MAPS_API_KEY`; gracefully falls back with explicit quota banner (`gmp-quota-exceeded`). |
| `/intelligence` (`IntelligencePage.tsx`) | `@google/genai` server proxy: Chat, Decisions (`gemini-decision-1`), Doc Analyzer, Deep Research, Live Audio, Image/Video, 20-Agent Council | `FULLY_IMPLEMENTED` | Grounded RAG prompts, 8 allowlisted NL analytics queries, prompt-injection defense, Cloud Vault save, plus link to AI Eval Suite. Requires server `GEMINI_API_KEY` for live LLM calls. |
| `/horizon` (`HorizonObservatoryPage.tsx`) | `horizon.ts` (`HORIZON_V30_CAPABILITY_MATRIX`, 7-stage Workflows, Forensics, Physics) | `PARTIALLY_IMPLEMENTED` | Forensics, 20-agent specs, and workflows are real; Thermal/Mechanical physics are `SIMULATED` and ERP/IIoT/WMS/Robotics are `INTEGRATION_READY`. |
| `/omniverse` (`OmniverseCenterPage.tsx`) | `omniverse.ts` (7-Layer Model, Multi-view BOM, 4 Industry DPP Validators, Chained Event Stream, CAPA, Claim Reconciliation, Parametric LCA, AI Eval Suite) | `PARTIALLY_IMPLEMENTED` | Quality CAPA, DPP validation, Event Stream, Claim Reconciliation, and 5-case AI Eval Suite are real deterministic tools; Carbon LCA is `SIMULATED`. |
| `/titan` (`TitanSingularityPage.tsx`) | `titanSingularity.ts` (Batch Genealogy, Requirement Verification Matrix, Defect Pareto, Material Sankey, TCO Twin, Bitemporal Timeline, NEXUS Proposals) | `PARTIALLY_IMPLEMENTED` | Genealogy, Calibration-check Verification Matrix, Spares, and NEXUS approval queue are real; TCO sensitivity & Sankey estimates depend on entered/demo baseline data. |
| `/worlds` (`GenieWorldPage.tsx`), `/game` (`SentinelGamePage.tsx`) | Genie 4 Live Interactions + Sentinel Drift 2D/WebGL interactive simulator | `SIMULATED` | Interactive simulation worlds; Sentinel Drift includes real deterministic physics and `localStorage` scores. |
| `/warranty` (`WarrantyOsPage.tsx`) | Vault warranty tracking, reminder lead windows, 1-click PDF claim dossiers (`jspdf`) | `FULLY_IMPLEMENTED` | Deterministic expiration alerts and exportable warranty/recall dossiers. |
| `/insights` (`SafetyInsightsPage.tsx`) | Three.js 6-mode Knowledge Galaxy (`KnowledgeGalaxy3D.tsx`) | `FULLY_IMPLEMENTED` | Orbital, radial, hierarchical, cluster, force, layered layouts with SwiftShader/software-WebGL coalescing. |
| `/notifications` (`NotificationsPage.tsx`) | In-app recall & warranty notifications with deduplication (`dedupeKey`) | `FULLY_IMPLEMENTED` | Tracks read/unread state and delivery status cleanly. |
| `/chat` (`GoogleChatPage.tsx`) | Client-side Google Workspace OAuth (`gapi` / GIS bearer token in memory) | `INTEGRATION_READY` | Requires Enterprise/Business Google Workspace & Cloud Console Chat API consent setup. |
| `/settings` (`SettingsPage.tsx`) | 5-Theme Engine, Soundscape, Workspaces, Quality Presets (`ULTRA`/`BALANCED`/`PERFORMANCE`), Optional Notification Channels | `FULLY_IMPLEMENTED` | Unconfigured Twilio/Resend/SMTP cleanly show `"Not Configured"` and disable dispatch buttons. |
| `/admin/*` (`AdminCommandPage.tsx`) | Notice moderation queue, Verification workflow, User RBAC (`admin`/`reviewer`/`consumer`), Audit Logs | `FULLY_IMPLEMENTED` | Protected server-side by `requireRole(['reviewer', 'admin'])` and `'admin'`. |

---

## 3. End-to-End Architecture & Unified 17-Dimension Digital Thread

### Product Universe Tabs (`src/components/product/ProductUniverseTabs.tsx`)
TRACENEST V11.0 organizes every product record into **17 cohesive, URL-addressable tabs** (`?tab=...`):
1. `overview` — 7-Mode Spatial Digital Twin + Quick Telemetry Cards + **8-Stage Unified Digital Thread & Claim-to-Evidence Gap Explorer**
2. `identity` — Canonical identifiers, GS1 Mod-10 check-digit verification, private serial/batch custody
3. `specifications` — Linked MBSE Safety/Thermal/Regulatory requirements (`ProductRequirement`)
4. `components` — Multi-level Hardware BOM table with lifecycle risk states (`active`, `nrnd`, `eol`, `single_source_risk`)
5. `materials` — Material declarations, origin countries, mass breakdown, RoHS/REACH restricted substances
6. `suppliers` — Derived Tier-1 / Tier-2 supplier relationships & single-source warnings
7. `manufacturers` — **NEW V11.0**: Legal OEM manufacturer attribution, jurisdiction origin tags, lot coverage, linked brand/OEM notices, provenance gap alerts
8. `digital_passport` — **ENHANCED V11.0**: **Passport Completeness Breakdown** (`Completed Mandatory / Recommended / Evidence Coverage / Data Freshness` + non-legal-compliance disclaimer) + Public QR sharing + GS1 Digital Link + unsigned W3C VC JSON-LD draft + Cyber Passport summary
9. `lifecycle` — Chronological immutable-style timeline (`PURCHASE` -> `DISPOSAL`) + log event form
10. `evidence` — Private purchase receipts, one-click Claim PDF, Offline HTML dossier export, Lab Calibration Reports (`TestLabReport`)
11. `safety` — Deterministic rule-based match history + 6-stage Recall Action Resolution Tracker
12. `warranty` — Coverage status, expiration warning window, replacement value, PDF generator
13. `maintenance` — Service schedule intervals, maintenance logs, compatible OEM/candidate replacement spares
14. `sustainability` — **NEW V11.0**: Recorded material mass, weighted recycled/recyclable percentages, restricted substance flags, repairability spare readiness, and explicitly `SIMULATED` parametric carbon LCA estimate
15. `engineering` — Engineering Change Orders (`EngineeringChangeOrder`) & safety-critical release impact
16. `ai_insights` — Scoped 20-Agent AI Council launchpad
17. `history` — Persistent collaborative team handoffs scoped by workspace + lifecycle audit timestamps.

### Digital Thread & Contradiction Engine (`src/lib/singularityV11.ts`)
- **Claim-to-Evidence Verification Rules:**
  - Recall Match without owner remediation action (`critical`)
  - Approved MBSE Requirement missing passing in-calibration Lab Report (`warning`)
  - GTIN barcode failing GS1 Mod-10 check-digit validation (`warning`)
  - EOL or single-source BOM component lacking replacement spare kits (`warning`)
  - Missing legal OEM manufacturer attribution (`info`)
  - Connected Electronics/Appliances missing Cyber Passport / SBOM linkage (`info`).

---

## 4. Data Model & Persistence Strategy

### Primary Cloud Database (Active)
- **Cloud Firestore & Firebase Authentication** (Project `molten-gradient-rbvhw`, Database `ai-studio-283668f9-fe90-4bb1-97d8-84be1af5f3f3`): Stores per-user Products, Lifecycle Events, Recall Actions, Cyber Passports, Notifications, Synced Cloud AI Workspace Records (`aiWorkspaceRecords`), and Public Passports (`publicPassports`), protected by `firestore.rules` ownership and role checks.

### Server-Side Demo / API Session & AI Proxy Store (`server.ts`, `src/server/store.ts`)
- Supports API session auth (`HttpOnly` HMAC cookies), deterministic Recall Radar & TrustScan notice matching, Titan engineering/BOM/ECO/Material/Lab/NEXUS proposal endpoints, Horizon agent observability logs, and rate-limited Gemini API proxying (`aiRateLimiter`, `authRateLimiter`).

### Relational Cloud SQL Status
- **`BLOCKED` (Quota Cap):** GCP project `molten-gradient-rbvhw` reached its Developer Edition instance quota (`max 2 instances per project`). All persistent application workflows operate cleanly on Firebase Firestore + browser storage without failing or blocking startup.

---

## 5. Security, RBAC & AI Governance (NIST AI RMF)

- **Secret Hygiene:** `GEMINI_API_KEY`, `SESSION_SECRET`, and optional notification credentials (`TWILIO_*`, `RESEND_API_KEY`, `SMTP_*`) live strictly on the Node.js server. Frontend client bundles receive only non-secret readiness status (`"Configured"` vs `"Not Configured"`).
- **Prompt Injection Defense (`detectPromptInjection` in `src/lib/horizon.ts`):** Screens user prompts and untrusted RAG snippets before agent execution, isolates untrusted datasheet text in XML boundaries (`<untrusted_data>`), logs blocked attempts without executing LLM tools, and enforces read-only allowlisted tools.
- **NIST AI RMF Alignment:**
  - *Govern & Map:* Explicit 20-agent tool allowlists/blocklists (`HORIZON_AGENTS`), provenance classification (`ai_extracted_pending_review` vs `official_government_source`).
  - *Measure:* Repeatable 5-case deterministic AI evaluation suite (`runDeterministicAiEvalSuite` in `src/lib/omniverse.ts`) accessible at `/omniverse?tab=governance` and linked directly from `/intelligence?tab=agents`.
  - *Manage:* Mandatory human-approval boundaries on NEXUS decision proposals, Engineering Change Orders, Notice Publishing, and Horizon 7-stage Workflows.

---

## 6. Visual Architecture & Hardware Performance Profiles

TRACENEST configures graphics fidelity in `src/lib/omegaVisuals.ts` and `src/context/ThemeContext.tsx` across four selectable tiers in `/settings`:
1. **`auto` (Auto Detect):** Automatically downgrades to `low_power` on software WebGL (`SwiftShader|llvmpipe|softpipe|Software|Basic Render`), `<= 2` CPU cores, mobile `< 640px`, or `prefers-reduced-motion`; uses `balanced` for `<= 6` cores / `< 1100px` viewports.
2. **`full` (`ULTRA · Full Fidelity`):** Up to 38 atmospheric nodes, max `1.75x` DPR, `45fps` target.
3. **`balanced` (`BALANCED`):** `1.5x` max DPR, `30fps` target, smooth integrated-GPU budget.
4. **`low_power` (`PERFORMANCE · Eco`):** Tuned specifically for **Windows 11 / Intel Core i5 16GB integrated graphics** and headless software WebGL: `1x` DPR cap, disabled nebula clouds/aurora ribbons, minimal `20fps` or `0fps` static draw under reduced motion, and coalesced single-frame scheduling on `KnowledgeGalaxy3D.tsx` and `SpatialDigitalTwinCanvas.tsx`.

---

## 7. Environment Variables & Optional Integrations Matrix

| Variable(s) | Required? | Purpose | When Unset / Behavior |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Required for live AI | Enables server-side `/api/ai/*` & `/api/horizon/*` Gemini SDK calls | Non-AI features work normally; AI routes return structured diagnostic errors |
| `VITE_GOOGLE_MAPS_API_KEY` | Optional | Renders Supply Chain & Hub pins in `/maps` | Displays fallback hub list without crashing |
| `SESSION_SECRET` | Optional | Signs Express API HMAC tokens | Falls back cleanly to ephemeral server random secret |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | **Optional** | Urgent SMS recall warnings | Status renders **`"Not Configured"`**; dispatch disabled cleanly |
| `RESEND_API_KEY`, `ALERT_FROM_EMAIL` | **Optional** | Resend automated email digests | Status renders **`"Not Configured"`**; falls back to SMTP if configured or disables cleanly |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | **Optional** | Standard SMTP email digest transport | Status renders **`"Not Configured"`**; server startup unaffected |

---

## 8. Implementation Governance Ledger & Honest Limitations

| Capability | Ledger State | Evidence / Verification Path |
| :--- | :--- | :--- |
| Deterministic Matching & GS1 GTIN Checks | `IMPLEMENTED` + `TESTED` | `src/lib/matchingEngine.test.ts`, `src/lib/horizon.test.ts` |
| 17-Dimension Product Dossier & Completeness Engine | `IMPLEMENTED` + `TESTED` | `src/lib/singularityV11.ts`, `src/lib/singularityV11.test.ts`, `ProductUniverseTabs.tsx` |
| TrustScan + Vault Cross-Check + 3-Way Comparison | `IMPLEMENTED` + `TESTED` | `TrustScanPage.tsx`, `singularityV11.test.ts` |
| Optional Twilio / Resend / SMTP Degradation | `IMPLEMENTED` + `TESTED` | `src/lib/integrations.ts`, `src/lib/integrations.test.ts`, `SettingsPage.tsx` |
| Carbon LCA & Battery Thermal Physics | `SIMULATED` | Clearly labeled `SIMULATED` with methodology & non-certification notices |
| Live Freight / ERP / IIoT / Robotics Gateways | `INTEGRATION_READY` | Registry & schema boundaries only; no live ERP/PLC telemetry claimed |
| Cloud SQL Managed Relational Instance | `BLOCKED` | Project instance quota limit (`molten-gradient-rbvhw`); Firestore active instead |

### Honest Known Limitations
1. **No Legal/Regulatory Certification Authority:** Passport completeness %, Cyber documentation readiness %, and material/restricted substance tables strictly summarize entered records and never constitute EU ESPR, CRA, RoHS, REACH, BIS, or UL legal compliance certification.
2. **Client-Only Google Workspace OAuth:** `/chat` requires manual Google Cloud Console brand/client configuration for external Business/Enterprise Workspace accounts.
3. **Next-Release Roadmap:** External OIDC SSO enterprise directory sync, live carrier/customs webhook ingestion adapters, signed W3C Verifiable Credential DID issuance (`did:web` KMS signing), and dedicated relational analytics warehouse once project SQL quota is expanded.
