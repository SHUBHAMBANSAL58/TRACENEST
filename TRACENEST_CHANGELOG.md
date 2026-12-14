# TRACENEST V20 — Changelog

## Baseline (Pre-V20 V19 Verified State)
- Implemented `reportStudio.ts` grounded intelligence snapshots, 5 structured Investigation Report templates with Markdown/JSON export, and Disclaimed Scenario Lab.
- Upgraded `ProductUniverseTabs.tsx` Context-Aware Entity Thread strip and 17 domain tabs.
- Upgraded `HeroIntelligenceCore3D.tsx` 10-part Quantum Reactor with HUD zoom/node controls and software-WebGL pacing.
- Verified `npm test` passing 171 tests across 6+ suites cleanly.

---

## V20 — Release 01 (Audit, Design System & Token Foundation)
- Authored complete V20 operational documentation suite (`TRACENEST_AUDIT.md`, `TRACENEST_DESIGN_SYSTEM.md`, `TRACENEST_IMPLEMENTATION_PLAN.md`, `TRACENEST_CHANGELOG.md`, `TRACENEST_TEST_REPORT.md`, `TRACENEST_KNOWN_LIMITATIONS.md`).
- Extended `src/index.css` with V20 material surface tokens (`.tn-frosted-graphite`, `.tn-translucent-panel`, `.tn-metallic-edge`, `.tn-surface-minimal`), `[data-surface-style]` bindings, and dynamic CSS environment custom properties (`--tn-light-intensity`, `--tn-motion-speed`, `--tn-bg-depth`).

## V20 — Release 02 (Nebula Environment Engine: 8 Presets & Tuning Studio)
- Upgraded `src/lib/omegaVisuals.ts` to 8 ambient environment presets (`nebula_ascendant`, `aurora`, `cosmos`, `quantum`, `engineering`, `obsidian`, `minimal`, `focus_silence`) with seamless legacy `'nebula'` normalization and persistent `EnvironmentConfig` bounds.
- Extended `ThemeContext.tsx`, `AmbientUniverseBackground.tsx`, and `SettingsPage.tsx` with granular tuning sliders (Particle Density, Glow/Light Intensity, Motion Speed, Perspective Grid, Background Depth, and 5 Surface Material Styles) plus live `firebaseConfig.projectId` binding.

## V20 — Release 03 (Application Shell, Workspace Modes & Command Palette 2.0)
- Added `analytics` (Data Analysis Workspace) as the 6th workspace mode across `apexReality.ts`, `ThemeContext.tsx`, and `AppShell.tsx`.
- Built `src/lib/investigationTray.ts` + slide-over **Investigation Tray** (`useInvestigationTray`) and keyboard-navigable grouped **Command Palette 2.0** (`ArrowUp`/`ArrowDown`/`Enter`) inside `AppShell.tsx` and `CommandPalette.tsx`.

## V20 — Release 04 (Nexus Ascendant Executive Dashboard)
- Refactored `DashboardPage.tsx` and `DashboardCenterZones.tsx` to cover asymmetric layout modes alongside dedicated Quick Action Deck (`QuickActionDeck`), Executive Report Studio Shortcuts (`ExecutiveReportsDeck`), Identifier & Evidence Completeness Breakdown (`DashboardQualityWarrantyBand`), Warranty Intelligence Strip, and Customize View section reordering.

## V20 — Releases 05 & 06 (Enterprise Tables, Module Personalities & Tray Pinning)
- Upgraded `VaultPage.tsx` + `VaultQuickInspectDrawer.tsx` (`?scanner=1` hydration, `Missing Batch/Lot` preset, `Roomy`/`Dense` density toggle, `Columns` visibility popover, sortable columns, `Quick Inspect`, and `Pin to Tray`).
- Upgraded `RecallRadarPage.tsx` with a 3rd `'table'` (**Enterprise Table**) view alongside 3D Scope and Cards, featuring sortable columns, column visibility popover, density switching, and `Pin to Tray`.
- Wired contextual `Pin to Tray` and grounded `/intelligence` AI deep links across `EngineeringWorkbenchPage.tsx`, `SupplyChainControlTowerPage.tsx`, and `CyberPassportPage.tsx`.

## V20 — Releases 07 & 08 (Product Galaxy 3.0 & Digital Twin / Trust Graph Studios)
- Expanded `KnowledgeGalaxy3D.tsx` and `ProductGalaxyModal.tsx` with 7 exploration focus presets, **Camera Bookmarks**, **Search-to-Focus**, 2-hop BFS **Trace Path** illumination (`traceGalaxyNeighborhoodPath`), accessible 2D List fallback, and HUD **Pin** to Investigation Tray.
- Added **Pin BOM Part** + explicit procedural disclosure (`Procedural 3D BOM Proxy` / `Procedural Enclosure Proxy`) in `SpatialDigitalTwinCanvas.tsx`, plus **Pin to Tray** and **Inspect Claim Chain** in `EvidenceTrustGraph.tsx`.

## V20 — Release 09 (Grounded AI Ecosystem, Deep-Link Hydration & Tray Dossiers)
- Added `normalizeReportType` and `formatReportAsCsv` (formula-injection safe) to `src/lib/reportStudio.ts`, plus `pinnedTrayItems` dossier scoping across all 5 structured report types.
- Upgraded `InvestigationReportStudioPanel.tsx` and `IntelligencePage.tsx` to hydrate `?tab=assistant&productId=...&q=...` and `?tab=reports&report=...&productId=...`, surface clickable Investigation Tray context chips, and export grounded reports in Markdown, CSV, JSON, and Print/PDF formats.

## V20 — Releases 10 & 11 (Responsive Polish, Doc Sync & Full Verification)
- Fixed `/cyber` (`CyberPassportPage.tsx`) horizontal overflow caused by grid children lacking `min-w-0` and `shrink-0` on the wrapping toolbar; fixed mobile `390x844` workspace-mode bar wrap in `DashboardPage.tsx`.
- Resolved TypeScript errors across `DashboardCenterZones.tsx` (`passportShareId`, `'scan'` drawer tab) and `VaultQuickInspectDrawer.tsx` (`barcode`).
- Synchronized `README.md`, `TRACENEST_IMPLEMENTATION_PLAN.md`, `TRACENEST_CHANGELOG.md`, and `TRACENEST_TEST_REPORT.md` after passing unit/API suites (`173/173`), TypeScript lint (`tsc --noEmit`), production build (`compile_applet`), Firestore rules lint (`eslint firestore.rules`), and full headless Chromium verification (`1440x900` Dark/Light + `390x844` Mobile) with zero console/page errors and zero horizontal overflow across all 12 core routes.

---

## Finalization Pass (Security Hardening, Route Splitting & Full Release QA)
- **Live WebSocket Authentication & Origin Guard (`src/server/liveWs.ts`, `src/server/auth.ts`, `server.ts`, `src/components/ai/LiveVoiceAudioPanel.tsx`)**: Refactored `parseActorFromToken()` so `/ws/live` upgrades verify HMAC session tokens, `HttpOnly` session cookies, or Firebase Admin ID tokens alongside origin allowlist checks (`401`/`403` rejection), parameter allowlists (`mode`, `voice`, `targetLang`), and payload size caps (`2 MB` max frame, `512 KB` audio chunk cap).
- **Extended AI Upload Signature & MIME Validation (`server.ts`)**: Enforced `validateUploadedMedia()` magic-byte checks and strict allowlists/blocklists across `/api/ai/decisions`, `/api/ai/analyze-document`, `/api/ai/semantic-search`, `/api/ai/images`, `/api/ai/music`, `/api/ai/video`, and `/api/ai/transcribe` (blocking `image/svg+xml`, HTML/JS active-script document uploads, and spoofed image binaries).
- **Route-Level Code Splitting & Vendor Chunks (`src/App.tsx`, `vite.config.ts`)**: Migrated workspace and 3D/heavy pages to `React.lazy()` with `<Suspense fallback={<RouteFallback />}>` and configured Rollup `manualChunks` (`vendor-three`, `vendor-charts`, `vendor-firebase`, `vendor-export`), keeping entry pages crisp while preserving `copy-unbundled-src-assets`.
- **Full QA Re-Verification**: Expanded `src/server/api.test.ts` to **174 / 174 passing tests**, verified `tsc --noEmit` (`0` errors), `npx eslint firestore.rules` (`0` errors), `npm run build` (`1.92s`), and full end-to-end Playwright interactive workflows (Demo auth, Product Create -> Read -> Edit -> Search -> Delete, TrustScan evaluation, Light/Dark theme switch, and desktop `1440x900` + mobile `390x844` visual & overflow checks across all 12 core modules).

---

## Version 3 — Complete Project Engineering Standard (QA, SEO/404, Accessibility, Perf & Ownership Docs)
- **Branded 404 & Crawl Hygiene (`src/pages/NotFoundPage.tsx`, `src/lib/routeMetadata.ts`, `src/components/RouteMetadataManager.tsx`, `public/robots.txt`, `index.html`)**: Replaced silent `* -> /` redirect with a clear `NotFoundPage` offering recovery links, synchronized dynamic `<title>` / `<meta name="description">` / `<meta name="robots">` (`index, follow` on public routes vs `noindex, nofollow` on private/auth/passport/404 routes), added `robots.txt`, inline SVG shield favicon, OpenGraph/Twitter tags, and Schema.org `WebApplication` JSON-LD.
- **Accessibility & Modal Polish (`src/components/AppShell.tsx`, `src/pages/LandingPage.tsx`)**: Added keyboard-focusable `"Skip to main content"` links targeting `#main-content` (`tabIndex={-1}`), plus `Escape` key and backdrop click dismissal on `LandingPage` legal dialogs.
- **Entry Bundle Splitting (`vite.config.ts`)**: Partitioned `vendor-react`, `vendor-motion`, `vendor-icons`, and `vendor-query`, reducing main `index-*.js` entry bundle by ~66% (`~814 KB -> 279 KB`).
- **Health Diagnostics (`server.ts`)**: Enriched `GET /api/health` with non-secret runtime readiness (`uptimeSec`, `storageMode`, `geminiConfigured`).
- **Complete Ownership & Delivery Docs**: Added `TRACENEST_PRD_AND_ARCHITECTURE.md`, `TRACENEST_LEARNING_GUIDE.md`, and `TRACENEST_INTERVIEW_PREP.md`; updated `README.md`, `TRACENEST_TEST_REPORT.md`, and `TRACENEST_CHANGELOG.md`.

---

## Universal Engineering & Security Readiness Pass
- **SSRF & UI External Link Defense (`src/lib/security.ts`, `src/server/evidenceRoutes.ts`, `src/components/ai/MultiTurnChatPanel.tsx`, `src/components/product/EvidenceTrustPanel.tsx`, `src/pages/CyberPassportPage.tsx`, `src/pages/TrustScanPage.tsx`)**: Expanded `isValidHttpUrl()` to block `0.0.0.0/8`, CGNAT `100.64.0.0/10`, IPv6 loopback/link-local/ULA/IPv4-mapped addresses, URL credentials, `.local`/`.internal`/`.localhost`/`.localdomain` suffixes, and single-label intranet hosts; added `safeExternalHref()` (`http:`/`https:` only) across dynamic UI links.
- **Auth, Session & Governance Hardening (`src/server/auth.ts`, `src/server/store.ts`, `server.ts`, `.env.example`)**: Removed unverified local-token bootstrap elevation, gated Firebase bootstrap promotion behind `email_verified === true`, replaced static demo seed password literals with env-configured overrides or random boot passwords, capped `revokedTokens` cache size, added `PROPOSAL_ALREADY_DECIDED` (`409` Conflict), added atomic `0o600` disk store saves, and added `ALLOW_DEMO_MODE=false` disable support.
- **Document Parser, Upload & Header Hardening (`src/server/docParser.ts`, `src/server/liveWs.ts`, `server.ts`, `vite.config.ts`)**: Added ZIP entry (`250`) and decompressed budget (`2 MB` / `8 MB`) limits, safe XML code-point decoding, OpenXML ZIP signature verification, `SAFE_HOST_HEADER_RE` host/forwarded-host checks, `apiMutationRateLimiter`, `Cross-Origin-Opener-Policy`, production HTTPS HSTS, structured Zod schemas in `/api/analytics/query`, and `import.meta.dirname` in `vite.config.ts`.
- **Regression Verification**: Expanded `npm test` to **183 / 183 passing tests across 6 suites**, confirmed `tsc --noEmit` (`0` errors), `npx eslint firestore.rules` (`0` errors), `compile_applet` build success, and headless Chromium verification (`0` console errors).
