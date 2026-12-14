# TRACENEST — PROJECT GODVERSE ∞ (V12.0)
## Forensic Codebase Audit, Classification Matrix, Migration Strategy & Permanent Governance Ledger

---

## 1. Grounded 9-Area Forensic Codebase Audit

### 1.1 Existing Working Modules
- **Authentication, Session & RBAC (`/src/context/AuthContext.tsx`, `/src/server/auth.ts`, `/firestore.rules`)**: Dual-mode authentication supporting Firebase Auth (Email/Password + Google Sign-In) and Express HMAC session auth + Demo Workspace (`consumer`, `reviewer`, `admin` personas). Bootstrapped admin protection (`bansalshubham182@gmail.com`) and strict owner/reviewer/admin separation.
- **27 Routed Application Views (`/src/App.tsx`)**: All 27 pages compile and resolve (`LandingPage`, `DashboardPage`, `VaultPage`, `ProductFormPage`, `ProductDetailsPage`, `RecallRadarPage`, `NoticeDetailsPage`, `IntelligencePage`, `SafetyInsightsPage`, `NotificationsPage`, `SettingsPage`, `AdminCommandPage`, `TrustScanPage`, `WarrantyOsPage`, `PublicPassportPage`, `CyberPassportPage`, `RegulatoryCommandPage`, `EngineeringWorkbenchPage`, `GoogleChatPage`, `HorizonObservatoryPage`, `SupplyChainControlTowerPage`, `OmniverseCenterPage`, `TitanSingularityPage`, `GeoMapsPage`, `GenieWorldPage`, `SentinelGamePage`, plus Auth views).
- **17-Tab Product Universe (`/src/components/product/ProductUniverseTabs.tsx`)**: Overview (Digital Twin), Safety Matches & Action Tracker, Passport/GS1/W3C VC Draft, Timeline & Service Events, Warranty & TCO, Evidence, Cyber & SBOM, Sustainability/Materials, Engineering/BOM/ECOs, Collaboration Notes, and Reports.
- **Deterministic Matching & Integrity Engines (`/src/lib/matchingEngine.ts`, `/src/lib/security.ts`, `/src/lib/v10Analytics.ts`)**: Rule-based identifier matching across model/batch/serial numbers with priority tie-breaking (`confirmed_match` > `potential_match` > `no_match`), GS1 Digital Link URI normalization, GTIN check-digit validation, SHA-256 integrity digests, and duplicate-serial / leading-zero collision checks.
- **Spatial & 3D Visualization Engines (`/src/components/AmbientUniverseBackground.tsx`, `/src/components/HeroIntelligenceCore3D.tsx`, `/src/components/KnowledgeGalaxy3D.tsx`, `/src/components/SpatialDigitalTwinCanvas.tsx`)**: Custom GLSL procedural reactor, 6-mode 3D Knowledge Galaxy (`orbital`, `radial`, `hierarchical`, `cluster`, `force`, `layered`) + 2D SVG fallback, and 7-mode 3D assembly explorer (`overview`, `exploded`, `thermal`, `electrical`, `pcb`, `recall_zone`, `serviceability`).
- **Document & Multimodal AI Studios (`/src/server/gemini.ts`, `/src/server/geminiFeatures.ts`, `/src/server/docParser.ts`)**: Gemini server-side proxies supporting native PDF/image analysis, Office archive parsing (`.docx`, `.xlsx`, `.pptx`, `.csv`, `.txt` via JSZip), `gemini-decision-1` rubric scoring, `gemini-embedding-2` semantic search, Deep Research interactions, Lyria, Omni video, Genie 4, and Live Audio WebSocket proxy.
- **Exports & Optional Dispatch (`/src/lib/pdfGenerators.ts`, `/src/lib/vaultExport.ts`, `/server.ts`)**: Avery QR sticker sheets (jsPDF), Warranty Claim PDF, Risk Forecast PDF/CSV, offline self-contained HTML dossier, CycloneDX/SPDX JSON, and strictly optional Twilio/Resend/SMTP/Slack/Discord dispatch.

### 1.2 Data Structures
- **Types (`/src/types/tracenest.ts`, 1,758 lines)**: Covers `Product`, `RecallNotice`, `ProductMatch`, `NotificationItem`, `ProductLifecycleEvent`, `RecallActionRecord`, `PublicProductPassport`, `CyberPassport`, `RegulatorySource`, `RegulatoryDocument`, `RegulatoryObligation`, `ProductRequirement`, `BomNode`, `EngineeringChangeOrder`, `MaterialDeclaration`, `TestLabReport`, `QualityCaseRecord`, `ManufacturingBatchRecord`, `ServiceSparePartRecord`, `AutonomousWorkflow`, `NexusDecisionProposal`, `ComplianceAuditEntry`, `ProductCollaborationNote`.
- **Persistence Blueprint (`/firebase-blueprint.json` + `/firestore.rules`)**: 18 entities mapped across 20 Firestore paths with strict `isValid*` schema gates, PII isolation under `/users/{userId}/private/{docId}`, immutable audit trails, and server-side Express persistence in `/src/server/store.ts` (2,818 lines).
- **V12 Gap Identified**: Missing a dedicated **`EvidenceRecord`** entity (for structured uploads/references, file metadata, SHA-256 digests, document types, expiry tracking, and explicit `uploaded_unverified` vs `human_verified` lifecycle states).

### 1.3 API Integrations
- **Real / Active**: Firebase Auth + Firestore, `@google/genai` server proxy routes (`/api/ai/*`), Google Maps JS SDK + Grounding (`/maps`), Google Workspace Chat Bearer client flow (`/chat`), Express REST API (`server.ts`, 100+ endpoints).
- **Optional (Disabled Gracefully When Unset)**: Twilio SMS (`/api/integrations/sms/dispatch`), Resend Email (`/api/integrations/email/digest`), SMTP Email, Slack & Discord Webhooks — all report `"Not Configured"` without failing server startup or fabricating credentials.
- **Simulated / Local-Only**: ERP/SAP/Teamcenter/Jira/Supplier API connectors in `/src/lib/omniverse.ts` (`INTEGRATION_READY` templates, not live ERP links), Supplier Disruption Blast Simulator in `SupplyChainControlTowerPage.tsx` (labeled `SIMULATED`), and browser-local Workspace Profiles in `ThemeContext.tsx`.

### 1.4 AI Capabilities
- Grounded Recall Notice Summarization (`/api/ai/explain`), Natural-Language-to-Allowlisted-Plan Analytics (`executeConstrainedAnalyticsQuery`), Multimodal Label Extraction (strictly user-confirmed before save), Decisions API, Deep Research, and Document Analysis (`analyzeUploadedDocument`).
- **V12 Gap Identified**: `analyzeUploadedDocument` passes up to `120_000` raw characters of Office/text files directly without deterministic section chunking, relevance ranking, or `[chunk-N]` citation anchors; predictive risk forecasting lacks transparent `Input data / Method / Horizon / Assumptions / Limitations` disclosures and insufficient-data thresholds.

### 1.5 Security & Config
- Server-only secrets (`GEMINI_API_KEY`, `SESSION_SECRET`, optional `TWILIO_*`, `RESEND_API_KEY`, `SMTP_*`). Never exposed in client bundles (`VITE_*` restricted to public client config).
- Prompt-injection guardrails (`scanPromptInjection`), Zod validation on request bodies, rate-limiting on AI/auth endpoints, CSV formula-injection neutralization (`'`), and `@firebase/eslint-plugin-security-rules` clean lint (`eslint.config.mjs`).
- **Cloud SQL Status**: Project `molten-gradient-rbvhw` reached Cloud SQL Developer Edition instance quota (2/2 instances); Firestore + Express store remain the active production persistence layer (`BLOCKED` for additional Cloud SQL provisioning on this project).

### 1.6 Missing Core Functionality (Targeted in V12.0)
1. **Default `BALANCED` Hardware Quality Profile**: Currently `ThemeContext.tsx` initializes `qualityMode` to `'auto'`, and `resolveVisualQuality()` upgrades 8-thread laptops (such as Windows 11 Intel i5 12th/13th gen with integrated graphics) to `'full'`. Default must be `BALANCED`.
2. **Dedicated Evidence Trust Engine (`EvidenceRecord`)**: Structured upload/attachment with SHA-256 content hashes, reviewer sign-off (`uploaded_unverified`, `under_review`, `human_verified`, `rejected`), expiry flags, and explicit coverage gap detection across `ProductUniverseTabs` and `SupplyChainControlTowerPage`.
3. **Expanded V12 Knowledge Galaxy Ontology**: Expand `buildProductKnowledgeGraph` & `KnowledgeGalaxy3D` beyond 8 node types to include `evidence`, `passport`, `lifecycle`, `regulation`, and `maintenance` nodes and typed relationships (`SUPPORTED_BY`, `IDENTIFIED_BY`, `SERVICED_BY`, `REGULATED_BY`, `MAINTENANCE_FOR`).
4. **Deterministic Document RAG Chunking & Citation Anchors**: Chunk parsed `.docx`/`.xlsx`/`.pptx`/`.csv`/`.txt` evidence locally with `[chunk-N]` IDs and lexical/keyword ranking before Gemini synthesis.
5. **Predictive Risk Transparency & Insufficient-Data Guard**: Display `Input data`, `Method`, `Horizon`, `Assumptions`, `Limitations`, and block misleading extrapolation when item/history count is below threshold (`insufficientData`).

### 1.7 Architecture Problems
- Large monolithic files (`server.ts` 3,389 lines, `src/lib/dataService.ts` 3,164 lines, `src/server/store.ts` 2,818 lines, `src/components/product/ProductUniverseTabs.tsx` 2,376 lines).
- Workspace switcher (`activeWorkspace`) exists in `localStorage` and tags collaboration notes, but does not filter multi-tenant database collections; UI labels should accurately clarify workspace tagging scope rather than implying hard backend tenant isolation.
- New V12 engines and routes will be authored as clean, decoupled modules (`src/lib/evidenceEngine.ts`, `src/lib/ragChunker.ts`, `src/lib/forecastTransparency.ts`, `src/server/evidenceRoutes.ts`) with dedicated `node:test` suites.

### 1.8 Visual Design Limitations
- **Anti-Slop Violations Identified**:
  - Decorative pulsing/colored dots in `LandingPage.tsx` (brand mark dot), `HeroIntelligenceCore3D.tsx` (status badge dot), and `DashboardPage.tsx` (`tn-pulse-high-risk` red circle).
  - Static pill badges (`rounded-full`) on supplier risk tier tags in `SupplyChainControlTowerPage.tsx` and tab counters in `ProductUniverseTabs.tsx`.
  - Redundant version/codename banners (`PROJECT INFINITY COMMAND · TRACENEST GODMODE INFINITY V10.0`) and 12 stacked KPI boxes across 3 rows on `DashboardPage.tsx`, crowding visual hierarchy.

### 1.9 Dependencies Required
- Existing dependencies (`three`, `recharts`, `jspdf`, `jszip`, `qrcode`, `@google/genai`, `firebase`, `firebase-admin`, `zod`, `lucide-react`, `motion`) already cover all V12.0 releases without introducing bundle bloat or unverified native binary installs.

---

## 2. Feature Status Classification Matrix

| Capability | Status | Grounded Basis |
|---|---|---|
| Core Auth, Vault, Deterministic Recall Matching, Notice Radar | `FULLY_IMPLEMENTED` | `server.ts`, `matchingEngine.ts`, `firestore.rules` |
| 17-Tab Product Universe, Digital Twin 3D, Knowledge Galaxy 3D | `FULLY_IMPLEMENTED` | `ProductUniverseTabs.tsx`, `SpatialDigitalTwinCanvas.tsx`, `KnowledgeGalaxy3D.tsx` |
| Multimodal AI Studio (PDF/Office/Vision/Decisions/Search/Live/Media) | `FULLY_IMPLEMENTED` | `gemini.ts`, `geminiFeatures.ts`, `docParser.ts` (requires `GEMINI_API_KEY`) |
| Avery QR PDF, Claim PDF, Offline HTML Dossier, CSV Exports | `FULLY_IMPLEMENTED` | `pdfGenerators.ts`, `vaultExport.ts`, `titan.ts` |
| Dedicated Evidence Vault (`EvidenceRecord`, SHA-256, Verify Workflow) | `FULLY_IMPLEMENTED` | Release 03/04 in V12.0 (`evidenceEngine.ts`, `evidenceRoutes.ts`, Firestore Rules, `EvidenceTrustPanel`) |
| Local Document RAG Chunking & `[chunk-N]` Citations | `FULLY_IMPLEMENTED` | Release 08 in V12.0 (`ragChunker.ts` + `geminiFeatures.ts` + `DocAnalyzerPanel.tsx`) |
| Knowledge Galaxy Extended V12 Ontology (Evidence/Passport/Reg/Maint) | `FULLY_IMPLEMENTED` | Release 07 in V12.0 (`lifecycle.ts`, `omegaVisuals.ts`, `KnowledgeGalaxy3D.tsx`, `SafetyInsightsPage.tsx`) |
| Predictive Risk Forecasting Transparency & Insufficient-Data Guard | `FULLY_IMPLEMENTED` | Release 09 in V12.0 (`forecastTransparency.ts` + `DashboardRiskCharts.tsx`) |
| Twilio SMS, Resend Email, SMTP, Slack/Discord Webhooks | `INTEGRATION_READY` | Optional server-side env config (`Not Configured` when absent) |
| Workspace Multi-Tenant Organization Isolation | `PARTIALLY_IMPLEMENTED` | Local workspace context tags collaboration notes; backend remains user-UID scoped |
| Supplier Disruption Blast Simulator & Sentinel Drift Game | `SIMULATED` | Explicit `SIMULATED` badges in UI (`SupplyChainControlTowerPage`, `SentinelGamePage`) |
| Cloud SQL PostgreSQL Provisioning | `BLOCKED` | GCP project quota limit (2/2 instances) |

---

## 3. Migration & Data Preservation Strategy
1. **Zero Destructive Schema Changes**: All existing Firestore paths, Express store keys, and TypeScript interfaces remain backward-compatible. New `evidenceRecords` collections default to `[]` if missing on `.data/tracenest-store.json`.
2. **Preserve Existing Test Suites & Routes**: All 27 client routes and existing `*.test.ts` suites remain intact and passing; new V12 pure modules add isolated `*.test.ts` coverage (`evidenceEngine.test.ts`, `ragChunker.test.ts`, `forecastTransparency.test.ts`).
3. **Honest Upgrade Path**: Legacy `BuildEvidenceVaultAudit` projections merge seamlessly with user-uploaded `EvidenceRecord` entries so existing products retain all historical BOM/SBOM/Lifecycle/Notice audit coverage while surfacing explicit unverified vs human-verified upload state.

---

## 4. Prioritized Release Plan & Governance Ledger

| Release | Scope | Target Modules | Status |
|---|---|---|---|
| **Release 01** | Forensic Audit, Classification Ledger & `BALANCED` Default Quality Budget | `docs/V12_GODVERSE_AUDIT_AND_LEDGER.md`, `ThemeContext.tsx`, `omegaVisuals.ts` | `COMPLETED` |
| **Release 02** | Visual GODVERSE Cleanup (Remove pulsing dots, static pills, KPI noise, redundant banners) | `LandingPage.tsx`, `HeroIntelligenceCore3D.tsx`, `DashboardPage.tsx`, `SupplyChainControlTowerPage.tsx`, `ProductUniverseTabs.tsx` | `COMPLETED` |
| **Release 03 & 04** | Evidence Trust Engine (`EvidenceRecord`, SHA-256 digest, Upload/Verify/Reject API + Firestore Rules + UI) | `evidenceEngine.ts`, `evidenceRoutes.ts`, `store.ts`, `firestore.rules`, `firebase-blueprint.json`, `EvidenceTrustPanel.tsx`, `SupplyChainControlTowerPage.tsx` | `COMPLETED` |
| **Release 05 & 06** | Workspace Context Clarity & Unified Product Dossier Actions | `AppShell.tsx`, `SettingsPage.tsx`, `ProductDetailsPage.tsx` | `COMPLETED` |
| **Release 07** | Extended Product Knowledge Galaxy Ontology (`evidence`, `passport`, `lifecycle`, `regulation`, `maintenance`) | `lifecycle.ts`, `omegaVisuals.ts`, `KnowledgeGalaxy3D.tsx`, `SafetyInsightsPage.tsx` | `COMPLETED` |
| **Release 08** | Local Document RAG Chunker with `[chunk-N]` Citations | `ragChunker.ts`, `ragChunker.test.ts`, `geminiFeatures.ts`, `DocAnalyzerPanel.tsx` | `COMPLETED` |
| **Release 09** | Predictive Forecast Methodology Transparency & Insufficient-Data Guard | `forecastTransparency.ts`, `forecastTransparency.test.ts`, `DashboardRiskCharts.tsx` | `COMPLETED` |
| **Release 10 & 11** | Full Automated Test Suite (`npm test`), Firestore ESLint + Deploy, `tsc --noEmit`, Build, and Playwright Desktop/Mobile Verification | All suites + `playwright-cli` | `COMPLETED` |
