# TRACENEST Master Engineering Audit, Traceability & Completion Report

**Project**: TRACENEST — Everything You Own. One Intelligent Safety Ecosystem  
**Audited Editions**:
1. **Full-Stack Platform** (`src/`, `server.ts`, `src/server/*`, `firestore.rules`, `firebase-blueprint.json`)
2. **Standalone Offline Single-File Edition** (`public/tracenest.html` + exported `tracenest.html` artifact)

---

## 1. Consolidated Requirements Traceability Register

| ID | Requirement & Intended Outcome | Source | Priority | Type | Acceptance Criteria | Relevant Artifact(s) | Status | Verification Method & Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **REQ-01** | Personal Product Vault (register, edit, delete, categorize, batch/lot/serial/model/warranty storage) | TRACENEST Core Brief | Critical | Functional | Authenticated users manage own products; leading zeros preserved; cross-user IDOR blocked (`403`) | `src/pages/VaultPage.tsx`, `src/pages/ProductFormPage.tsx`, `src/pages/ProductDetailsPage.tsx`, `server.ts`, `firestore.rules` | **VERIFIED COMPLETE** | `src/server/api.test.ts`, `src/lib/security.test.ts`, Playwright smoke QA |
| **REQ-02** | Deterministic Recall Matching Engine (`batch` → `lot` → `serial`/range → `model` → `brand+name`, no brand-only match) | TRACENEST Core Brief | Critical | Functional | Exact rules yield `confirmed_match` / `potential_match` / `no_match`; brand alone never matches | `src/lib/matchingEngine.ts`, `public/tracenest.html` | **VERIFIED COMPLETE** | `src/lib/matchingEngine.test.ts` (all assertions pass) |
| **REQ-03** | Recall Radar, Official Sources, Deduplicated Notifications & Human Verification Workflow (`draft` → `pending` → `verified` → `published`) | TRACENEST Core Brief | Critical | Functional / Security | Consumers see only published notices; reviewers verify; admins publish/withdraw; notifications deduplicated by `dedupeKey` | `src/pages/RecallRadarPage.tsx`, `src/pages/NoticeDetailsPage.tsx`, `src/pages/AdminCommandPage.tsx`, `src/pages/NotificationsPage.tsx`, `server.ts`, `firestore.rules` | **VERIFIED COMPLETE** | `src/lib/security.test.ts`, `src/server/api.test.ts`, `npx eslint firestore.rules` |
| **REQ-04** | Lifecycle Event Ledger, Warranty OS, Recall Action Tracker, TrustScan Pre-Purchase Check & Privacy-Sanitized QR Passports | TRACENEST Core + V10.0 | High | Functional / Privacy | Timeline persists; public QR passport strips `serialNumber`, `seller`, `purchasePrice`; revocation returns `404` | `src/lib/lifecycle.ts`, `src/pages/WarrantyOsPage.tsx`, `src/pages/TrustScanPage.tsx`, `src/pages/PublicPassportPage.tsx` | **VERIFIED COMPLETE** | `src/lib/lifecycle.test.ts`, `src/server/api.test.ts` |
| **REQ-05** | Server-Side Gemini AI (`gemini-4-hydrogen`) for Notice Explanation, Product/Invoice/Notice Extraction & Safety Assistant | TRACENEST Core Brief | High | Functional / AI Safety | Runs solely server-side with `GEMINI_API_KEY`; outputs grounded/advisory; untrusted inputs wrapped in delimiters with 30s timeout | `src/server/gemini.ts`, `src/pages/IntelligencePage.tsx`, `server.ts` | **VERIFIED (Code/Validation)**; Live LLM calls require `GEMINI_API_KEY` | `src/server/api.test.ts` (malformed/missing inputs `400`/`404` & media magic-byte checks `400`); live API requires user secret |
| **REQ-06** | APEX Expansion: Cyber SBOM Passport (CycloneDX/SPDX parsing, advisories, firmware history, reviewer queue) & Regulatory Intelligence (versioned clauses, compliance obligations) | TRACENEST APEX | High | Functional | Parses CycloneDX/SPDX deterministically; enforces reviewer gates & ownership isolation | `src/lib/apex.ts`, `src/pages/CyberPassportPage.tsx`, `src/pages/RegulatoryCommandPage.tsx` | **VERIFIED COMPLETE** | `src/lib/apex.test.ts`, `src/server/api.test.ts` |
| **REQ-07** | TITAN Expansion: Multi-Level BOM, Engineering Requirements, ECO Digital Thread Impact Traversal & Command Palette (`Ctrl/Cmd+K`) | TRACENEST TITAN / V10.0 | High | Functional | Bottom-up & top-down BOM/req/regulation impact traversal; non-admin self-approval blocked (`403`) | `src/lib/titan.ts`, `src/pages/EngineeringWorkbenchPage.tsx`, `src/components/CommandPalette.tsx` | **VERIFIED COMPLETE** | `src/lib/titan.test.ts`, `src/server/api.test.ts` |
| **REQ-08** | Standalone Single-File Offline Edition (`tracenest.html`) with 12 screens, Dark/Light themes, SVG Product Galaxy, JSON/CSV I/O & 9-check Self-Diagnostics | TRACENEST V10.0 | High | Functional / UX | Zero external CDNs; `localStorage` persistence + corrupted storage recovery; responsive desktop & mobile (`390x844`) with 0 overlaps | `/public/tracenest.html` (4,897 lines), artifact `tracenest.html`, `src/pages/SettingsPage.tsx` | **VERIFIED COMPLETE** | Playwright desktop & mobile verification, 9/9 self-diagnostics, `vite build` output check |
| **REQ-09** | Security, Secrets, Repo Hygiene, Proxy/CORS/CSRF, Upload Validation & Hardened Error Handling | Security Master Prompt | Critical | Security / Ops | Secrets excluded from git & `dist/`; strict CORS/CSRF; `trust proxy`; imageUrl & magic-byte validation; JSON error handler | `.gitignore`, `.env.example`, `server.ts`, `src/server/auth.ts`, `src/lib/security.ts`, `src/components/ProductImageFrame.tsx`, `firestore.rules`, `walkthrough.md` | **VERIFIED COMPLETE** | `npm test`, `npx eslint firestore.rules`, `npm run lint`, `npm run build`, `dist/` secret scan |

---

## 2. Conflict Reconciliation Decisions

1. **Dual Persistence Modes (Firebase Cloud Sync vs. Express Local/Demo Store)**:
   - **Conflict**: Preview and automated tests run without interactive Google Sign-In, while Firebase users require Firestore + Security Rules persistence.
   - **Resolution**: Preserved dual routing in `src/lib/dataService.ts` and `src/server/auth.ts` — Firebase-authenticated sessions persist directly to Firestore (enforced by `firestore.rules`), while email/password and Demo Workspace sessions use HMAC-signed `HttpOnly` cookies / Bearer tokens backed by `TracenestStore`.
2. **Demo Workspace Access vs. Strict RBAC**:
   - **Conflict**: Automated preview journeys (`?autostart=1`, Demo Consumer / Admin Workspace) require instant preview access, whereas production RBAC forbids self-escalation on standard registration.
   - **Resolution**: Standard `/api/auth/register` always locks role to `consumer` (ignoring client-supplied roles), while `/api/auth/demo-session` issues explicitly tagged `authMode: 'demo'` tokens scoped to seeded demo accounts (`demo_consumer_01`, `demo_admin_01`) for evaluation.
3. **Full-Stack App vs. Zero-Dependency Offline Single-File App**:
   - **Conflict**: Full-stack Vite+Express features cannot run offline from `file://`, whereas V10.0 requested a single self-contained `tracenest.html`.
   - **Resolution**: Kept both editions cleanly decoupled and linked from **Settings** (`Open Offline App` & `Download tracenest.html`) without duplicating React logic or breaking Vite builds.

---

## 3. Hardening Changes Applied (Final Consolidated Pass)

1. **`/server.ts`**:
   - Enabled `app.set('trust proxy', 1)` so `req.ip` and `req.secure` reflect Cloud Run reverse-proxy headers accurately; added stale-key pruning in `createRateLimiter`.
   - Replaced wildcard `*.run.app` CORS matching with `getAllowedOrigins(req)` (exact `APP_URL`, `localhost:3000`, `127.0.0.1:3000`, and active host).
   - Added CSRF origin / `Sec-Fetch-Site` check blocking cross-site cookie-authenticated `POST`/`PUT`/`PATCH`/`DELETE` requests (`403`).
   - Added `validateUploadedMedia()` verifying base64 syntax, `< 4.5 MB` size, and JPEG/PNG/WebP/PDF magic-byte headers on `/api/ai/extract-*`.
   - Enforced `isValidImageUrl` on `productBodySchema`, `isValidHttpUrl` on `inlineNoticeSchema.sourceUrl`, Zod schemas on `demo-session`, `verify`, `withdraw`, and `aiProductContextSchema`, plus safe AI 502 error messages and a global 4-argument JSON error middleware (`400`/`413`/`500`).
2. **`/src/server/gemini.ts`**:
   - Configured `timeout: 30_000` on `GoogleGenAI` client, added `parseGeminiJson` (stripping optional markdown fences safely), and wrapped all untrusted inputs in `<untrusted_data>` tags with explicit prompt-injection guard instructions.
3. **`/src/server/auth.ts` & `/src/server/store.ts`**:
   - Converted `revokedTokens` to an expiry-pruned `Map<string, number>`; added startup warning when `SESSION_SECRET` is unset in production; updated `resetPasswordWithToken` to compare SHA-256 digests with `crypto.timingSafeEqual`.
4. **`/src/lib/security.ts`, `/src/components/ProductImageFrame.tsx`, `/src/pages/ProductFormPage.tsx` & `/.gitignore`**:
   - Added `isValidImageUrl()` blocking `javascript:`, `data:`, protocol-relative `//`, traversal `..`, and private SSRF hosts across client form validation, defensive `<img>` rendering, and server API validation.
   - Expanded `/.gitignore` with `*.pem`, `*.key`, `.tracenest-data.json`, and `server.js`.
5. **Regression Tests & Security Walkthrough**:
   - Added unit and API security regression tests in `/src/lib/security.test.ts` and `/src/server/api.test.ts`.
   - Created `/walkthrough.md` with `# Security Summary` and `## PoC Verification`.

---

## 4. Known Limitations & External Deployment Prerequisites

- **Server Store Scope**: `TracenestStore` (`src/server/store.ts`) persists locally to `.data/tracenest-store.json`, and `rateLimiter` / `revokedTokens` are single-instance in-memory maps; horizontal multi-instance scaling should back Express sessions and rate limits with Cloud Firestore/SQL and Redis.
- **Dependency Audit (`bun audit`)**: Reports 2 transitive advisories in `@grpc/grpc-js` (`<1.13.6`) nested inside `firebase` (`13.4.0`) and `firebase-admin` (`14.5.1`). TRACENEST does not host a gRPC server, and upgrading `firebase`/`firebase-admin` awaits upstream SDK bumps.
- **Production Environment Secrets Required**:
  - `GEMINI_API_KEY`: Required in server environment/Secrets for live Gemini AI endpoints (`502` friendly error returned safely when absent).
  - `SESSION_SECRET`: Recommended persistent 32+ byte secret in production so API session tokens survive server restarts.
  - `firestore.rules` Deployment: Rules pass ESLint cleanly; deploying updated rules to live Firebase project `molten-gradient-rbvhw` requires explicit user authorization (`DeployRules`).
