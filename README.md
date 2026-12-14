# TRACENEST

**Know What You Own. Know What Could Put It at Risk.**
**Everything You Own. One Intelligent Safety Ecosystem.**

TRACENEST is a personal product safety, recall intelligence, digital product passport, and lifecycle management platform delivered in two complementary editions inside this repository:

- **Full-Stack Platform (`src/`, `server.ts`, `firestore.rules`)**: A multi-user React 19 + TypeScript + Express + Three.js + Firebase Auth/Firestore + server-side Google Gemini AI operating system with 12 core modules, 27 routes, 8 ambient Nebula environment presets, 6 functional workspace modes (`Command`, `Executive`, `Focus`, `Investigate`, `Spatial`, `Analysis`), Investigation Tray dossiers, Enterprise Data Tables, and SBOM/Digital Twin studios.
2. **Standalone Offline Edition (`public/tracenest.html`)**: A zero-dependency, single-file HTML5 / CSS3 / Vanilla JS edition persisted exclusively in browser `localStorage`, accessible directly at `/tracenest.html`, via **Settings → TRACENEST Standalone Offline Edition**, or offline as a local HTML file.

---

## Architecture & Tech Stack

### Full-Stack Web Application
- **Frontend (`src/`)**: React 19, TypeScript, Vite, Tailwind CSS v4 (`@tailwindcss/vite`), React Router v7, TanStack Query v5, Three.js (`HeroIntelligenceCore3D`, `KnowledgeGalaxy3D`, `SpatialDigitalTwinCanvas`, `EvidenceTrustGraph`, `RecallRadarScope`, `HolographicPassportStage`), Recharts (`RecallTrendChart`, `CategoryRiskChart`), `qrcode`, `jspdf`, `jszip`, and `motion/react`.
- **Backend (`server.ts`, `src/server/`)**: Express.js REST API (`tsx server.ts` on port `3000`) with Vite middleware in development, static `dist/` serving in production, WebSocket Live Audio proxy (`liveWs.ts`), HMAC-signed `HttpOnly` cookie + Bearer session tokens (`scrypt` password hashing, `Partitioned` CHIPS attribute over HTTPS), Firebase Admin token verification, rate limiting, Zod validation, and server-side `@google/genai` endpoints with prompt-injection guards (`detectPromptInjection`).
- **Database & Security (`firebase-blueprint.json`, `firestore.rules`)**: Cloud Firestore (`firebase-applet-config.json`) with hardened Eight-Pillar security rules for Firebase-authenticated users, paired with a JSON-backed persistence store (`src/server/store.ts`) for local API auth and demo sessions.
- **Deterministic Core Engines (`src/lib/`)**:
  - `matchingEngine.ts`: Priority-ordered identifier matching (`batchNumber` → `modelNumber` → `serialNumber`/range → `brand` + family similarity). Never uses AI to guess recall matches and never surfaces unverified drafts to consumers.
  - `omegaVisuals.ts` & `apexReality.ts`: 8 Nebula Environment presets, granular shader/motion tuning bounds, 6 Workspace Modes, 7 Product Galaxy focus presets, camera bookmarks, 2-hop BFS relationship path tracing, and software-WebGL performance budgets.
  - `investigationTray.ts` & `reportStudio.ts`: Cross-module entity pinning into the Investigation Tray (`product`, `notice`, `supplier`, `evidence`, `component`, `passport`, `regulation`), 5 structured source-cited report dossiers with Markdown/CSV/JSON/PDF export, deep-link URL normalization, and explicitly disclaimed Hypothetical What-If Scenario Lab.
  - `lifecycle.ts`, `apex.ts`, `titan.ts`, `v10Analytics.ts`, `vaultExport.ts`, `vaultScanner.ts`: Warranty expiration engine, privacy-sanitized QR Public Passports (`/passport/:shareId`), CycloneDX/SPDX SBOM parsers, multi-level BOM/ECO graph traversal, constrained 8-intent NL analytics, camera QR/barcode parsing, and formula-safe CSV/PDF exports.

### Standalone Offline Edition (`public/tracenest.html`)
- **Single-File Stack**: Pure semantic HTML5, centralized Dark/Light CSS design tokens, Vanilla ES6+ JavaScript, inline accessible SVG charts, and browser `localStorage`.

---

## Folder Structure

```text
.
├── server.ts                         # Express backend + Vite dev middleware + REST API routes
├── index.html                        # SPA entry HTML & OpenGraph metadata
├── package.json                      # Scripts & dependencies
├── tsconfig.json                     # TypeScript configuration
├── vite.config.ts                    # Vite build & static asset copy plugin
├── eslint.config.mjs                 # ESLint configuration (includes @firebase/eslint-plugin-security-rules)
├── firebase-blueprint.json           # Firestore data schema & collection definitions
├── firestore.rules                   # Hardened Firestore Security Rules
├── firebase-applet-config.json       # Provisioned Firebase project & Firestore database ID
├── TRACENEST_AUDIT.md                # Forensic architecture & gap audit
├── TRACENEST_DESIGN_SYSTEM.md        # Obsidian/Light design tokens, surface classes & typography
├── TRACENEST_IMPLEMENTATION_PLAN.md  # Staged V20 release matrix & verification gates
├── TRACENEST_CHANGELOG.md            # Release changelog
├── TRACENEST_TEST_REPORT.md          # Automated test, build, lint & browser verification ledger
├── TRACENEST_KNOWN_LIMITATIONS.md    # Procedural 3D & external integration boundaries
├── TRACENEST_PRD_AND_ARCHITECTURE.md # PRD, Data Lifecycle, API Failure Matrix, Ops & ADRs
├── TRACENEST_LEARNING_GUIDE.md       # Developer ownership walkthrough & 6 hands-on exercises
├── TRACENEST_INTERVIEW_PREP.md       # 80+ interview questions, coding drills & live demo checklist
├── public/
│   ├── robots.txt                    # Crawler directives protecting private workspace routes
│   └── tracenest.html                # Standalone Offline single-file HTML application
└── src/
    ├── App.tsx                       # Client router & 27 routes
    ├── context/                      # AuthContext & ThemeContext (5 themes + 8 env presets)
    ├── components/                   # AppShell, CommandPalette, 3D studios, Enterprise drawers & AI panels
    ├── pages/                        # 12 core modules across Dashboard, Vault, Radar, Cyber, Intelligence, etc.
    ├── lib/                          # Deterministic engines, Firebase SDK setup, seed data & unit tests
    ├── server/                       # Auth/session crypto, Gemini AI integration, store & API integration tests
    └── types/tracenest.ts            # Shared TypeScript domain contracts
```

---

## Setup & Development

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Environment variables** (configure via AI Studio Secrets or local `.env`; see `.env.example` — never commit secrets):
   - `GEMINI_API_KEY`: Google Gemini API key (server-side only; Gemini endpoints return explicit configuration guidance if unset while deterministic fallbacks stay functional).
   - `VITE_GOOGLE_MAPS_API_KEY`: Optional Google Maps Platform browser key for interactive Geospatial Supply Maps (`/maps`).
   - `APP_URL`: Public application URL added to server CORS allowlist and OAuth callbacks.
   - `SESSION_SECRET`: Optional HMAC signing secret for API session tokens (uses ephemeral random fallback per boot if unset; configure a strong persistent secret in production).
   - `ALLOW_DEMO_MODE`: Set to `true` for preview/demo login or `false` in production to disable `/api/auth/demo-session`.
   - `ADMIN_EMAIL`: Bootstrap administrator email address for verified Firebase login resolution.
   - `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`: Optional SMS alert dispatch credentials.
   - `RESEND_API_KEY`, `ALERT_FROM_EMAIL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`: Optional email recall digest credentials.

3. **Start the development server on port `3000`**:
   ```bash
   npm run dev
   ```
   - Full-stack SPA: `http://localhost:3000/`
   - Standalone Offline Edition: `http://localhost:3000/tracenest.html`

4. **Verification Commands**:
   ```bash
   npm run lint                     # TypeScript type-check (tsc --noEmit)
   npm test                         # Runs unit & API integration suites (183 tests across 6 suites)
   npx eslint firestore.rules       # Validates Firestore rules with Firebase security plugin
   npm run build                    # Builds code-split production bundle
   ```

5. **Production Start**:
   ```bash
   npm run build
   NODE_ENV=production npm start
   ```

---

## Deployment & Rollback Notes

- **Build output**: `npm run build` outputs the compiled SPA to `dist/` alongside `dist/tracenest.html` and `dist/src/assets/images/`.
- **Express serving**: `server.ts` enforces strict origin/host checks, security response headers (`X-Content-Type-Options: nosniff`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, `Referrer-Policy`, HTTPS production `Strict-Transport-Security`, and iframe compatibility), and `NODE_ENV=production` static file serving.
- **Database rules**: Changes to `firestore.rules` must be validated with `npx eslint firestore.rules` and deployed via Firebase deployment tooling when updating a connected Firebase project.
- **Rollback**: Re-deploy the prior git commit/tag along with its corresponding `dist/` bundle and `firestore.rules` ruleset.

---

## Security & Transparency Principles

- **Server-side AI isolation**: All `@google/genai` calls execute strictly inside `src/server/`; no API key is bundled into `dist/assets/`.
- **Zero client role trust**: Registration endpoints ignore caller-supplied elevated roles (`role: 'admin'`), and ownership/RBAC is enforced server-side and in `firestore.rules`.
- **Honest safety & 3D disclosures**: Sample recall notices are clearly labeled as `Sample Seed Notice`. `SpatialDigitalTwinCanvas` and `HeroIntelligenceCore3D` explicitly disclose procedural 3D proxies when external CAD/GLTF models are absent. Cyber Passports disclose that TRACENEST does not perform independent laboratory testing.

---

## Known Limitations

See `TRACENEST_KNOWN_LIMITATIONS.md` for full details on procedural 3D proxies, optional unconfigured integration credentials (`GEMINI_API_KEY`, `VITE_GOOGLE_MAPS_API_KEY`, `TWILIO_*`, `RESEND_API_KEY`/`SMTP_*`), software-WebGL throttling, and regulatory boundaries.

---

## Screenshots & Interactive Walkthrough Verification

Before pushing to GitHub, capture fresh runtime screenshots into a `docs/screenshots/` folder while running `npm run dev` on `http://localhost:3000`:
- `landing-desktop.png` — Public landing page (`/`), deterministic matching overview, and vault preview
- `nexus-dashboard.png` — Authenticated Nexus Command Centre (`/dashboard`) with collapsible side rails, Quick-Action Drawer, Product Recall Trends chart, and Category Recall Risk distribution
- `evidence-trust-graph.png` — Supply Chain & Evidence Trust Graph (`/supply-chain?tab=evidence`) with spring physics and harmonic pulse halos
- `product-galaxy-3d.png` — Interactive 3D Product Galaxy (`KnowledgeGalaxy3D`) with 2D/List accessible modes
- `mobile-dashboard.png` — Mobile `390x844` responsive view (`0` horizontal overflow)

---

## Developer Ownership, Architecture & Interview Documentation

- [`TRACENEST_PRD_AND_ARCHITECTURE.md`](./TRACENEST_PRD_AND_ARCHITECTURE.md) — Product Requirements Document, Data Lifecycle & Privacy, API Failure Matrix, Observability, Rollback Checklist, and Architecture Decisions
- [`TRACENEST_LEARNING_GUIDE.md`](./TRACENEST_LEARNING_GUIDE.md) — End-to-end architecture walkthrough, file map, and 6 hands-on engineering exercises
- [`TRACENEST_INTERVIEW_PREP.md`](./TRACENEST_INTERVIEW_PREP.md) — 80 technical interview Q&As, real debugging war stories, 60-second pitch, and Live Demo Checklist

---

## Future Improvements

1. **Automated Regulatory Feed Connectors**: Add scheduled webhook/RSS adapters for CPSC, EU Safety Gate, and BIS advisories feeding directly into Reviewer Draft queues.
2. **Distributed Rate Limiter & Persistent Store Adapter**: Support optional Redis rate-limiting and PostgreSQL/Cloud SQL persistence behind the existing `src/server/store.ts` interface for multi-instance horizontal Cloud Run deployments.
3. **E2E CI Pipeline**: Add GitHub Actions running `npm run lint`, `npm test`, `npx eslint firestore.rules`, and `npm run build` on every pull request.

---

## GitHub Repository Completion Metadata (Phase 14)

- **Recommended Repository Name**: `tracenest-product-intelligence`
- **Repository Description**: `Full-stack product safety, deterministic recall matching, digital product passport, and spatial supply-chain intelligence platform built with React 19, TypeScript, Express, Three.js, Recharts, Firebase Firestore, and Gemini AI.`
- **Recommended Topics**: `product-safety`, `recall-intelligence`, `digital-product-passport`, `react`, `typescript`, `express`, `threejs`, `recharts`, `firebase`, `firestore-security-rules`, `gemini-ai`, `sbom`
- **Recommended Future Commit Strategy**: Adopt Conventional Commits (`feat:`, `fix:`, `security:`, `perf:`, `docs:`, `test:`) on short-lived feature branches with `npm run lint && npm test && npm run build` gating merges into `main`.

