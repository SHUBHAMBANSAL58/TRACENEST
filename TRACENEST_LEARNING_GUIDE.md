# TRACENEST — Full Developer Ownership & Learning Guide (Phase 12)

This guide is written so you can read, explain, debug, extend, and own every layer of **TRACENEST** independently without relying on an AI assistant.

---

## 1. System Architecture at a Glance

```text
Browser (React 19 + TypeScript + Tailwind v4 + Three.js + Recharts + TanStack Query)
   │
   ├── Auth & Data Adapter (src/context/AuthContext.tsx + src/lib/dataService.ts)
   │     ├── Firebase Auth + Cloud Firestore (when signed in via Google/Email Firebase)
   │     └── Express REST API + HMAC Cookie/Bearer (Demo mode & local API accounts)
   │
   ├── Route & Metadata Control (src/App.tsx + src/components/RouteMetadataManager.tsx)
   │
   ▼
Express Server (server.ts on Port 3000)
   ├── Dev: Vite Middleware Mode (HMR disabled) | Prod: Static dist/ serving
   ├── Auth & RBAC Middleware (src/server/auth.ts)
   ├── Persistence Store (src/server/store.ts -> local JSON store)
   ├── Grounded AI & Upload Validation (server.ts, src/server/gemini.ts, src/server/docParser.ts)
   ├── Authenticated Live WebSocket Proxy (src/server/liveWs.ts -> /ws/live)
   └── Static Offline Companion Edition (public/tracenest.html)
```

---

## 2. Folder & Key File Map

- `server.ts`: Main Express app factory (`createApp()`) and entrypoint (`startServer()`). Hosts auth, products, notices, engineering/BOM/ECO, Omniverse CAPA, Titan materials, Gemini AI proxy routes, health diagnostics (`/api/health`), CSRF/CORS checks, and magic-byte validation (`validateUploadedMedia`).
- `src/App.tsx`: React Router v7 route registry (27 lazy-loaded & eager pages), `RequireAuth` / `RequirePrivileged` route guards, `RouteMetadataManager`, and `NotFoundPage`.
- `src/context/AuthContext.tsx` & `src/context/ThemeContext.tsx`: Client session management (`apiFetch` attaching Bearer/cookie session, Demo Consumer/Admin toggles) and 5 themes / 8 Nebula presets / 6 workspace modes / motion & sound preferences.
- `src/lib/`: Pure TypeScript business logic & deterministic test targets:
  - `matchingEngine.ts`: Recall identifier matching engine.
  - `vaultAnalytics.ts`: Time-series recall trends (`buildProductRecallTrendsOverTime`) & category risk distributions (`buildCategoryRecallRiskDistribution`).
  - `graphPhysics.ts`: Pure 1D/3D spring integrators (`stepSpring1D`, `stepSpringVec3`) and harmonic halo pulse math (`computeHaloPulseVisuals`).
  - `omegaVisuals.ts` & `apexReality.ts`: Spatial layouts, dashboard section ordering, quality budgets, workspace modes, galaxy focus/bookmark math.
  - `routeMetadata.ts`: Deterministic SEO title/description/robots policy resolver per pathname.
  - `security.ts`: Input normalization, safe URL checks, prompt-injection helpers.
- `src/components/`: Reusable UI & engines (`AppShell`, `DashboardQuickActionDrawer`, `DashboardSidePanels`, `ProductRecallTrendsChart`, `CategoryRecallRiskChart`, `EvidenceTrustGraph`, `KnowledgeGalaxy3D`, `HeroIntelligenceCore3D`, `CommandPalette`, `ErrorBoundary`).
- `firestore.rules` & `firebase-blueprint.json`: Declarative Firestore schema and security rules verified by `@firebase/eslint-plugin-security-rules`.

---

## 3. Deep-Dive Walkthroughs of Key Modules

### A. Deterministic Matching (`src/lib/matchingEngine.ts`)
- **Why it exists**: Never guesses recall risk using AI probabilities.
- **How `evaluateProductMatch()` works**:
  1. Ignores any notice whose `status !== 'published'` or `verificationStatus !== 'verified'`.
  2. Normalizes identifiers (trimmed, case-insensitive, stripping separator punctuation where appropriate).
  3. Checks priority hierarchy:
     - **Priority 1 (`confirmed_match`)**: Exact `batchNumber`/`lotNumber` overlap when model/brand aligns.
     - **Priority 2 (`confirmed_match` or `potential_match`)**: Exact `serialNumber` or numeric serial range match → `confirmed_match`; brand + `modelNumber` match when notice requires a specific batch that the user left blank → `potential_match` ("Verify batch sticker").
     - **Priority 3 (`potential_match`)**: Same brand + normalized product name family overlap without exact identifier confirmation.
     - **Default (`no_match`)**: Returns clear reasoning without false assurance.

### B. Spring Physics & Pulse Animations (`src/lib/graphPhysics.ts` + `EvidenceTrustGraph.tsx` + `KnowledgeGalaxy3D.tsx`)
- **Why decoupled**: Physics math (`stepSpring1D`, `stepSpringVec3`) runs cleanly in `node:test` without DOM/WebGL mocks.
- **How it avoids React frame lag**: Both `EvidenceTrustGraph` (SVG refs) and `KnowledgeGalaxy3D` (Three.js mesh refs) mutate transform/scale/opacity directly inside `requestAnimationFrame` instead of calling React `setState` 60 times per second.
- **Accessibility & Hardware Safety**: Checks `reducedMotion` and `isSoftwareGl` (SwiftShader detection); when active, snaps springs immediately (`settled: true`) and disables continuous pulse animation to eliminate motion sickness and headless CPU stalls.

### C. Security & Upload Pipeline (`server.ts`, `src/server/auth.ts`, `src/server/liveWs.ts`)
- **Session & RBAC**: Passwords use Node `crypto.scryptSync` with timing-safe comparison; API sessions use HMAC-SHA256 tokens stored in `HttpOnly`, `SameSite` cookies. Cross-origin cookie mutations without matching `Origin` are rejected with `403`.
- **WebSocket Guard (`/ws/live`)**: HTTP `upgrade` events invoke `parseActorFromToken()` + `isAllowedLiveOrigin()` **before** completing the WebSocket handshake—returning `401` on invalid auth and `403` on untrusted origins.
- **Media & Document Magic-Byte Guard (`validateUploadedMedia`)**: Rejects active executable formats (`image/svg+xml`, HTML, JavaScript) and verifies real leading binary signatures (`PNG`, `JPEG`, `WEBP`, `GIF`, `PDF`, `WAV`, `MP3`/`ID3`, `OGG`, `MP4/M4A`, `WEBM`) so renamed malicious payloads are blocked with `400`.

---

## 4. Essential Developer Workflow Commands

```bash
npm run dev                  # Starts Express + Vite dev server on http://localhost:3000
npm run lint                 # TypeScript type-check (tsc --noEmit)
npm test                     # Runs 183 unit & API integration tests via tsx --test
npx eslint firestore.rules   # Validates Firestore rules security constraints
npm run build                # Builds Vite dist/ bundle + copies assets & public/
NODE_ENV=production npm start # Serves compiled dist/ build on port 3000
```

---

## 5. Hands-On Independent Exercises (To Master This Codebase)

Complete these 6 exercises yourself to build full fluency in TRACENEST:

### Exercise 1 (Frontend Component + Analytics): Add a Warranty Window Filter to `CategoryRecallRiskChart`
- **Goal**: Add a `All | Expiring ≤30d` toggle button in `src/components/CategoryRecallRiskChart.tsx` that filters `products` before calling `buildCategoryRecallRiskDistribution()`.
- **Verify**: Write a unit check in `src/lib/vaultAnalytics.test.ts` and confirm `npm test` + `npm run lint` pass.

### Exercise 2 (Pure Business Logic): Extend `matchingEngine.ts` for GTIN-14 Normalization
- **Goal**: Inspect `src/lib/matchingEngine.ts` and ensure 12-digit UPC / 13-digit EAN / 14-digit GTIN barcodes normalize leading zeros cleanly when matching `affectedGtins`.
- **Verify**: Add 2 test cases in `src/lib/matchingEngine.test.ts` and run `npx tsx --test src/lib/matchingEngine.test.ts`.

### Exercise 3 (Backend Validation): Add a Field-Length Check on a New Note Endpoint
- **Goal**: Pick any endpoint in `server.ts`, trace its `zod` schema, reject strings >500 chars with `400`, and verify existing CRUD behavior still works.
- **Verify**: Add a supertest-style `fetch` assertion inside `src/server/api.test.ts` and run `npx tsx --test src/server/api.test.ts`.

### Exercise 4 (Accessibility & Routing): Add a Dynamic Document Title Suffix per Product in `ProductDetailsPage.tsx`
- **Goal**: Inspect `src/components/RouteMetadataManager.tsx` and update `ProductDetailsPage.tsx` so once a product loads, `document.title` includes the product name (`{product.name} | TRACENEST`).
- **Verify**: Navigate to `/vault/<id>` in browser DevTools and verify the tab title updates cleanly and resets when navigating away.

### Exercise 5 (Performance & Bundle Audit): Inspect Vite Chunks After Modifying Lazy Imports
- **Goal**: Run `npm run build` and inspect `ls -lhS dist/assets/`. Identify which component imports `@google/genai` or `jspdf` and verify it is NOT pulled into the landing entry chunk `index-*.js`.

### Exercise 6 (Debugging Drill): Diagnose & Fix an Intentional Rule Failure in `firestore.rules`
- **Goal**: Run `npx eslint firestore.rules` cleanly first, review how `request.auth.uid == userId` and `request.resource.data.keys().hasOnly(...)` protect against IDOR and shadow-field injection (`security_spec.md`), and trace all 12 "Dirty Dozen" adversarial payloads conceptually against the ruleset.
