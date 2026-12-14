# TRACENEST Developer Learning Guide

This guide explains how **TRACENEST** is structured and how data moves through every layer of the codebase so you can understand, modify, and debug the project confidently on your own.

---

## 1. Big Picture: Two Editions, One Purpose

TRACENEST helps owners organize physical products, track warranties and maintenance, and compare product identifiers against safety notices without false certainty. Inside this repository, it exists in two forms:

1. **The Full-Stack Web App (`src/` + `server.ts` + `firestore.rules`)**
   - Built with **React 19**, **TypeScript**, **Vite**, **Express**, **Firebase Auth/Firestore**, and server-side **Google Gemini AI**.
   - Supports multiple user roles (`consumer`, `reviewer`, `admin`), QR Public Passports, Software Bill of Materials (SBOM) Cyber Passports, Regulatory Clause Diffing, and Engineering BOM / ECO traceability.
2. **The Standalone Offline App (`public/tracenest.html`)**
   - A single, zero-dependency HTML file served at `/tracenest.html` (and downloadable directly from Settings).
   - Stores everything in browser `localStorage`, runs a local deterministic matching engine and rule-based assistant, and includes 12 screens plus JSON/CSV backup/restore.

---

## 2. How Folders & Files Map to Responsibilities

| Path | Responsibility | When to Open It |
| :--- | :--- | :--- |
| `server.ts` | Express HTTP server, security headers, CORS, rate limits, REST API routes, and Vite dev middleware. | Adding or fixing an API endpoint, status code, or validation schema. |
| `src/server/auth.ts` | Password hashing (`scrypt`), HMAC-signed session cookies (`tracenest_session`), Firebase ID token verification, RBAC guards (`requireAuth`, `requireRole`). | Debugging login, roles, cookie flags (`Partitioned`, `HttpOnly`), or `401`/`403` errors. |
| `src/server/store.ts` | Data persistence store for API & preview modes (users, products, notices, matches, notifications, audit logs, cyber, regulatory, BOM/ECO). | Checking default seeded users/notices or adding a new server-side collection. |
| `src/server/gemini.ts` | Server-only `@google/genai` integration using structured JSON outputs (`gemini-4-hydrogen`). | Updating AI prompts, schemas, or `GEMINI_API_KEY` error handling. |
| `src/lib/matchingEngine.ts` | Pure deterministic recall matching algorithm (Rule 1 Batch → Rule 2 Model → Rule 3 Serial/Range → Rule 4 Brand+Family). | Tuning how products match recall notices or testing edge cases like leading zeros. |
| `src/lib/lifecycle.ts` | Warranty evaluator, privacy-sanitized QR Public Passport builder, TrustScan pre-purchase logic, and Knowledge Graph generator. | Changing what fields appear on public QR passports or how warranty states work. |
| `src/lib/apex.ts` | Pure TypeScript SBOM parser (CycloneDX & SPDX), EoS cyber status, and regulatory LCS text diffing. | Extending SBOM format support or compliance clause comparisons. |
| `src/lib/titan.ts` | Multi-level BOM tree builder (with cycle detection), Digital Thread ECO impact traversal, SVG graph coordinates, and offline dossier HTML export. | Modifying engineering BOM hierarchies or ECO impact analysis. |
| `src/context/AuthContext.tsx` | React context managing Firebase Auth, API cookie/Bearer auth, and the temporary Demo Workspace. | Fixing sign-in redirects, token refresh, or demo workspace switching. |
| `src/pages/*` & `src/components/*` | UI screens, navigation shell (`AppShell.tsx`), global command palette (`CommandPalette.tsx`), and status badges (`StatusSignals.tsx`). | Adjusting layout, forms, accessibility, or visual design. |
| `firestore.rules` & `firebase-blueprint.json` | Cloud Firestore schema documentation and strict server-verified access/validation rules. | Changing database fields or hardening multi-tenant permissions. |
| `public/tracenest.html` | Self-contained V10.0 HTML/CSS/Vanilla JS app. | Editing the offline standalone version without touching React/Node build tooling. |

---

## 3. Core Flows Step-by-Step

### Flow A: Authentication & Role Enforcement
1. A user signs in via `LoginPage` (`src/pages/AuthPages.tsx`) using email/password (`POST /api/auth/login`) or Google Sign-In (`firebase/auth`).
2. `server.ts` verifies credentials via `scrypt` timing-safe hash comparison in `src/server/auth.ts` and issues an HMAC-signed token stored in an `HttpOnly` cookie (`SameSite=None; Secure; Partitioned` over HTTPS so preview iframes work safely).
3. On protected endpoints, `requireAuth` parses either the `Authorization: Bearer ...` header (for Firebase ID tokens or API tokens) or the `tracenest_session` cookie.
4. `requireRole(['reviewer', 'admin'])` checks the server-stored role (or Firebase custom claim / bootstrap email), never trusting any `role` field sent in `req.body`.

### Flow B: Product Registration & Deterministic Matching
1. A consumer saves a product via `POST /api/products` (or in `public/tracenest.html`).
2. Zod validates lengths and field formats on the server.
3. `evaluateProductAgainstAllNotices()` in `src/lib/matchingEngine.ts` filters **strictly** for `status === 'published'` notices (`draft` or `rejected` notices are excluded).
4. Identifiers are normalized (`normalizeIdentifier` uppercases and removes punctuation while **preserving leading zeros** like `"004982"`).
5. Matching runs in strict priority:
   - **Rule 1**: Exact `batchNumber` match → `confirmed_match`
   - **Rule 2**: Exact `modelNumber` match → `confirmed_match` unless the notice lists specific `affectedBatches` (in which case missing batch = `potential_match`, mismatched batch = `no_match`)
   - **Rule 3**: Serial number exact or alphanumeric range (`START..END`) → `confirmed_match`
   - **Rule 4**: Brand + product family token overlap → `potential_match` (brand alone without product alignment is `no_match`)
6. `shouldCreateNotification()` deduplicates alerts by `(ownerId, productId, noticeId, matchStatus)` so re-running matching never spams duplicate notifications.

### Flow C: Server-Side Gemini AI Features
1. Features such as explaining a notice (`POST /api/ai/explain-notice`) or extracting label data (`POST /api/ai/extract-product`) validate input payloads with Zod on Express (`server.ts`) and enforce `aiRateLimiter`.
2. `src/server/gemini.ts` reads `process.env.GEMINI_API_KEY`, calls `gemini-4-hydrogen` with a JSON `responseSchema`, and returns structured data.
3. Crucially, AI outputs are **never** used to decide safety recalls deterministically or auto-approve regulatory compliance—they carry provenance like `ai_extracted_pending_review` or `ai_generated_explanation`.

### Flow D: Privacy-Safe QR Public Passports
1. A product owner enables sharing and toggles fields in `PassportShareSettings` (`showModelNumber`, `showBatchNumber`, `showWarrantyStatus`, `showSafetyStatus`, `showCategoryAndRoom`).
2. `buildPublicPassportPayload()` explicitly constructs a **whitelist** object for `/passport/:shareId`, guaranteeing `serialNumber`, `purchasePrice`, `seller`, and `notes` are never exposed publicly.

---

## 4. How Security & Validation Decisions Were Made

- **IDOR Prevention**: Every product, lifecycle event, BOM node, requirement, and ECO endpoint checks `existing.ownerId === req.actor.uid` (unless `admin` where explicitly permitted), returning `403` before leaking or mutating records.
- **Validation at Boundaries**: Express endpoints parse `req.body` through Zod schemas (returning `400` instead of crashing with `500` on missing nested arrays—verified in `api.test.ts` on `/api/ai/explain-notice`).
- **Firestore Eight-Pillar Rules**: Document IDs (`<= 128`, regex-constrained), timestamp equality (`request.time`), `keys().hasOnly(...)` field whitelisting to prevent shadow field injection, email verification checks, and immutable `/auditLogs`.
- **XSS Prevention**: React escapes JSX by default; `public/tracenest.html` and `generateSelfContainedHtmlDossier()` route every dynamic string through an HTML entity escaper (`esc()` / `escapeHtml()`).

---

## 5. Practical Hands-On Learning Exercises

Try these 4 small tasks on a separate branch to build mastery of this codebase:

1. **Feature Extension (Matching Rule Test)**:
   - Open `src/lib/matchingEngine.ts` and `src/lib/matchingEngine.test.ts`.
   - Add support for matching `lotNumber` in `evaluateProductAgainstNotice` right after `batchNumber` (matching `public/tracenest.html`), then write 2 `node:test` cases proving `lotNumber` confirms a match and preserves leading zeros. Run `npm test`.
2. **Backend Validation Practice**:
   - Open `server.ts` around `POST /api/products` and inspect its Zod schema.
   - Add a length cap and friendly error message for `warrantyProvider`, then write an assertion in `src/server/api.test.ts` sending an invalid payload and asserting HTTP `400`.
3. **Standalone HTML UI Task**:
   - Open `public/tracenest.html` and search for `APP_CONFIG.categories`.
   - Add a new category `"Baby & Nursery"` and verify in your browser (`http://localhost:3000/tracenest.html`) that it appears in Register Product, Universe filters, Insights bar chart, and passes all 9 checks in Settings → Self-Diagnostics.
4. **Debugging Exercise**:
   - Deliberately break `isValidHttpUrl` in `src/lib/security.ts` (for example, allowing `127.0.0.1`) and run `npm test` to watch `security.test.ts` pinpoint the SSRF regression, then restore it cleanly.
