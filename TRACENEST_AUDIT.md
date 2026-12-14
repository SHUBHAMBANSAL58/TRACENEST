# TRACENEST — Forensic Technical & Design Audit (V20 Baseline)

## 1. Purpose & Scope
This forensic audit records the verified architecture, modules, persistence, AI integrations, 3D engines, UI surfaces, performance characteristics, and current gaps of **TRACENEST** prior to executing **V20 — Nebula Ascendant ∞**. All claims below are grounded directly in repository source inspection.

---

## 2. Architecture & Technology Stack
| Layer | Verified Implementation |
| --- | --- |
| **Frontend Runtime** | React 19 + TypeScript + Vite 6 (`vite.config.ts`), Tailwind CSS v4 (`@tailwindcss/vite`), React Router DOM v7, TanStack React Query v5 |
| **Backend Server** | Express server (`server.ts`, 3,392 lines) mounting Vite middleware in development (`npm run dev`), serving REST `/api/*`, WebSocket Live (`src/server/liveWs.ts`), and production static build |
| **Database & Persistence** | Primary persistent store (`src/server/store.ts`) backed by Firebase Admin / Firestore (`firebase-applet-config.json`: Project `molten-gradient-rbvhw`, Database ID `ai-studio-283668f9-fe90-4bb1-97d8-84be1af5f3f3`) with Firestore Security Rules (`firestore.rules`) |
| **Authentication** | Firebase Auth (`src/lib/firebase.ts`) + HMAC-signed HTTP-only session cookies (`src/server/auth.ts`) and RBAC (`user`, `reviewer`, `admin`) |
| **3D & Spatial Rendering** | `three` + `@types/three` (Custom `HeroIntelligenceCore3D`, `KnowledgeGalaxy3D`, `SpatialDigitalTwinCanvas`, `EvidenceTrustGraph`, `RecallRadarScope`, `HolographicPassportStage`) |
| **Data Visualization** | `recharts` (`RecallTrendChart`, `CategoryRiskChart`), custom SVG/Canvas topology graphs |
| **AI & Grounded Workflows** | `@google/genai` server-side routes (`src/server/gemini.ts`, `src/server/geminiFeatures.ts`) enforcing prompt-injection guards (`detectPromptInjection`), schema validation (`zod`), and deterministic fallback synthesis |
| **Export & Capture** | `jspdf`, `jszip`, `qrcode`, native `navigator.mediaDevices` camera QR/barcode scanner |
| **Automated Test Runner** | `npm test` (`tsx --test` across 31 unit & API suites; baseline 171 tests / 6+ suites green) |

---

## 3. Existing Routes & Module Inventory (All 27 Pages Preserved)
Verified in `src/App.tsx`:
1. `/` — `HomePage` (Landing & overview)
2. `/auth` — `AuthPage`
3. `/dashboard` — `DashboardPage` (Nexus Command Centre)
4. `/vault`, `/vault/new`, `/vault/:id` — `VaultPage`, `NewProductPage`, `ProductDetailPage`
5. `/engineering` — `EngineeringWorkbenchPage`
6. `/supply-chain` — `SupplyChainControlTowerPage`
7. `/maps` — `GeoSupplyMapsPage`
8. `/omniverse` — `OmniverseOsPage`
9. `/titan` — `TitanSingularityPage`
10. `/worlds` — `GenieWorldsPage`
11. `/game` — `SentinelDriftGamePage`
12. `/horizon` — `HorizonObservatoryPage`
13. `/cyber` — `CyberPassportPage`
14. `/regulatory` — `RegulatoryCommandPage`
15. `/trustscan` — `TrustScanPage`
16. `/warranty` — `WarrantyOsPage`
17. `/radar` — `RecallRadarPage`
18. `/intelligence` — `IntelligencePage` (Assistant, Investigation Report Studio, Decisions, Research)
19. `/insights` — `SafetyInsightsPage`
20. `/notifications` — `NotificationsPage`
21. `/chat` — `GoogleChatBridgePage`
22. `/settings` — `SettingsPage`
23. `/admin` — `AdminCommandPage`
24. `/passport/:slug` — `PublicPassportPage`
25. `/scan` — `PublicScanPage`
26. `*` — `NotFoundPage`

---

## 4. Visual, UX & Structural Findings
### 4.1 Strengths Already Established
- **Real Grounded Data Pipeline**: KPIs, recall matches, warranty deadlines, evidence completeness, and AI reports derive deterministically from registered `Product`, `RecallNotice`, `EvidenceRecord`, `EngineeringRequirement`, `BomNode`, and `EngineeringChangeOrder` records.
- **Software-WebGL Safety**: `detectSoftwareWebGl()` and `createQualityBudget()` in `src/lib/omegaVisuals.ts` prevent SwiftShader/headless GPU hangs with `targetFps` throttling, DPR caps, and `afterDraw()` pacing.
- **Theme Token Foundation**: `@custom-variant dark` and `.tn-panel`, `.tn-obsidian-glass`, `.tn-surface-carbon`, `.tn-surface-precision` work across Light and Dark modes.
- **Rich Search Index**: `CommandPalette.tsx` already indexes Vault products, notices, suppliers, evidence, BOM nodes, requirements, ECOs, AI agents, and routes with recent-search persistence.

### 4.2 Verified Gaps Addressed in V20 — Nebula Ascendant ∞
1. **Environment Presets (6 vs 8)**: `omegaVisuals.ts` currently defines 6 presets (`nebula`, `aurora`, `quantum`, `obsidian`, `engineering`, `minimal`), lacking dedicated `INFINITE COSMOS` (`cosmos`), `FOCUS SILENCE` (`focus_silence`), and formalized `NEBULA ASCENDANT` (`nebula_ascendant`) with smooth backward compatibility for saved settings.
2. **Environment Control Studio Missing Granular Sliders**: Users currently choose theme, quality (`low_power | balanced | full`), motion, and sound, but cannot tune **Particle Density**, **Light/Glow Intensity**, **Animation Speed**, **Background Depth**, **Perspective Grid Visibility**, or **Glass Surface Style** (`obsidian_glass | dark_titanium | frosted_graphite | soft_translucent | minimal_elevated`).
3. **Workspace Modes (5 vs 6)**: `apexReality.ts` supports `command | executive | focus | investigation | spatial`. A dedicated **Data Analysis Workspace** (`analytics`) is needed to re-prioritize analytical tables, evidence completeness breakdowns, and charts.
4. **Dashboard Zones F, I, K Coverage**: `DashboardPage.tsx` currently places Evidence & Data Completeness primarily in the side rail (hidden in Executive mode) and lacks a dedicated center **Zone F: Evidence Completeness Breakdown**, a structured **Zone I: Quick Action Deck** integrated cleanly above/with the slide-out drawer, **Zone J: Executive Report Studio Shortcuts**, and **Zone K: Personalized Section Preferences**.
5. **Enterprise Table Affordances**: Inventory (`VaultPage`) and Recall (`RecallRadarPage`) views need sortable columns, column visibility toggles, row density switching, and quick side-drawer inspection.
6. **Product Galaxy & Spatial Ecosystem Enhancements**: `KnowledgeGalaxy3D` and spatial views need **Search-to-Focus**, **Camera Bookmarks**, **Relationship Path Tracing**, an **Investigation Tray** connecting graph selections directly to Investigation Reports, and guaranteed 2D graph/list accessibility.
7. **Hardcoded Display Bug**: `SettingsPage.tsx` displays a hardcoded string `molten-gradient-rbvhw` rather than reading `firebaseConfig.projectId` directly from `firebase-applet-config.json`.
8. **Module Contextual AI Shortcuts**: Core pages (`Vault`, `Engineering`, `Supply Chain`, `Cyber Passport`, `TrustScan`, `Warranty`, `Recall Radar`, `Regulatory`) can better deep-link active entity context into `/intelligence?tab=assistant` or `?tab=reports`.

---

## 5. Security, Integrity & Honesty Boundaries
- No fabricated telemetry, fake compliance certifications, or hardcoded API keys exist in the UI or repo.
- Every 3D CAD/twin primitive (`HeroIntelligenceCore3D`, `SpatialDigitalTwinCanvas`) must clearly indicate when geometry is procedural/illustrative vs imported STEP/CAD models.
- All prompt inputs to Gemini endpoints undergo `detectPromptInjection` and strict Zod schema validation server-side.
