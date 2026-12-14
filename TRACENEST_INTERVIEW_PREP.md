# TRACENEST — Technical Interview & Live Demo Preparation Package (Phase 13)

All answers below correspond directly to actual modules, patterns, and verified behavior in this repository.

---

## 1. 60-Second Project Pitch
> "I built **TRACENEST**, a full-stack product safety, recall intelligence, and digital product passport platform designed to solve a real gap: product recall notices sit scattered across regulatory portals while consumers and teams lose batch codes, serial numbers, and warranties. TRACENEST stores structured product identifiers in a private Vault, runs a deterministic rule-based matching engine (`batch > model > serial > brand`) against human-verified notices so recall alerts are never AI guesswork, and layers on interactive 3D spatial ecosystems, supply-chain trust graphs, and server-side Gemini AI dossiers with prompt-injection and upload validation safeguards. It runs on React 19, TypeScript, Express, Firebase Firestore with hardened security rules, Three.js, and Recharts, backed by 183 automated unit and API integration tests."

---

## 2. 5-Minute Structured Technical Walk-Through
1. **Problem & Core Rule (`0:00–0:45`)**: Explain why AI should assist clarity (summarizing official notices, extracting receipts awaiting confirmation), while deterministic rules decide `confirmed_match` vs `potential_match`. Show `LandingPage.tsx` → `TrustScanPage`.
2. **Auth & Dual Persistence (`0:45–1:45`)**: Walk through `AuthContext.tsx` & `firestore.rules` (isolated `/users/{uid}/...` collections, `email_verified` + admin role lock) vs `server.ts` Express HMAC cookie/Bearer mode for local API & demo workspaces.
3. **Nexus Dashboard & Interactive Analytics (`1:45–3:00`)**: Show collapsible side rails (`DashboardSidePanels.tsx`), Quick-Action Drawer (`DashboardQuickActionDrawer.tsx` — 1-click SBOM/CSV import + undo, QR Passport, Scoped Safety Scan), and Recharts `ProductRecallTrendsChart` + `CategoryRecallRiskChart`.
4. **3D Galaxy, Trust Graph & Security Engineering (`3:00–4:15`)**: Show spring physics + harmonic pulse in `EvidenceTrustGraph.tsx` and `KnowledgeGalaxy3D.tsx` (`graphPhysics.ts`), software-WebGL throttling, `/ws/live` WebSocket auth guard, and magic-byte upload validation.
5. **Testing, Performance & Verification (`4:15–5:00`)**: Highlight `183 / 183` passing `tsx --test` assertions, `tsc --noEmit`, `eslint firestore.rules`, Vite bundle splitting (`index` trimmed from ~814 KB to ~279 KB), and Playwright cross-viewport verification.

---

## 3. Beginner Interview Questions (30)

1. **What problem does TRACENEST solve?** Centralizes owned product identifiers (model, batch, serial, warranty) and matches them against verified safety recall notices.
2. **What frontend stack does TRACENEST use?** React 19, TypeScript, Vite, Tailwind CSS v4, React Router v7, TanStack Query v5, Recharts, Three.js, and Motion.
3. **What backend framework powers `/api/*`?** Node.js with Express (`server.ts`), running on port `3000`.
4. **Why is `tsx` used to run `server.ts`?** It executes TypeScript directly on Node without a separate server build step (`tsx server.ts`).
5. **What is the difference between `npm run dev` and `npm start`?** `dev` runs Express with Vite middleware (`vite.middlewares`) for development; `NODE_ENV=production npm start` serves prebuilt static files from `dist/`.
6. **Where are shared TypeScript domain types defined?** `src/types/tracenest.ts`.
7. **What are the three user roles in TRACENEST?** `consumer` (or `user`), `reviewer`, and `admin`.
8. **What is a `confirmed_match` vs `potential_match`?** Confirmed means batch/serial/model identifiers align directly with a published recall; Potential means brand/model matches without confirmed batch data, prompting user inspection.
9. **Why aren't draft notices visible to regular consumers?** Only `status === 'published'` and `verificationStatus === 'verified'` notices pass the consumer visibility and matching gate.
10. **What is a Digital Product Passport in TRACENEST?** A shareable QR/URL record (`/passport/:shareId`) showing only fields the owner opted to reveal.
11. **What does the Quick-Action Drawer do?** Provides a slide-over panel on the dashboard for 1-click catalog/SBOM import (with Undo), rapid QR Passport publishing, and instant safety scans.
12. **How are dashboard charts built?** Using Recharts (`ComposedChart` in `ProductRecallTrendsChart.tsx` and stacked `BarChart` / `PieChart` in `CategoryRecallRiskChart.tsx`).
13. **What is `public/tracenest.html`?** A standalone single-file offline HTML/CSS/JS edition persisted purely in browser `localStorage`.
14. **How does light/dark theming work?** CSS custom properties (`--tn-bg`, `--tn-surface`, `--tn-cyan`, etc.) in `src/index.css` paired with `ThemeContext.tsx` and `.dark` class toggling.
15. **How does keyboard navigation skip repetitive sidebar links?** A `sr-only focus:not-sr-only` `"Skip to main content"` link in `AppShell.tsx` and `LandingPage.tsx` jumps focus to `#main-content`.
16. **What happens if a user visits an unknown URL?** `src/App.tsx` renders `NotFoundPage` (`*` wildcard) with recovery links and sets `<meta name="robots" content="noindex, nofollow">`.
17. **What is TanStack React Query used for?** Caching, loading/error states, and invalidating product, notice, notification, and BOM queries after mutations.
18. **How is form validation handled?** Client validation paired with strict `zod` schemas on Express endpoints in `server.ts`.
19. **What happens on `GET /api/health`?** Returns `200 JSON` with service status, timestamp, uptime, storage mode, Gemini readiness, and optional integration readiness.
20. **Why is `GEMINI_API_KEY` never prefixed with `VITE_`?** `VITE_*` variables get bundled into client browser code; keeping `GEMINI_API_KEY` server-only prevents secret exposure.
21. **What is CSV formula-injection sanitization in `vaultExport.ts`?** Prefixing dangerous leading characters (`=`, `+`, `-`, `@`) so spreadsheet apps cannot execute formulas upon opening exported CSVs.
22. **How does `ErrorBoundary.tsx` help reliability?** It catches unhandled React render exceptions, keeps stored records safe, and gives users a clean recovery button.
23. **Where are environment variable templates documented?** In `.env.example` (never containing real keys).
24. **What is `robots.txt` doing in `public/`?** It keeps public pages (`/`, `/radar`, `/trustscan`) crawlable while disallowing private workspaces (`/dashboard`, `/vault`, `/admin`) and `/api/`.
25. **How do collapsible dashboard side panels preserve screen space?** Left Safety Rail and Right Portfolio Rail toggle between full rails and compact docked icon strips persisted in `localStorage`.
26. **What is `CommandPalette.tsx` (`Ctrl/Cmd + K`)?** A global search and navigation switcher indexing Vault products, notices, suppliers, modules, and recent commands.
27. **How are notifications kept relevant?** Matching deduplicates alerts by `(productId, noticeId)` and tracks unread vs resolved states.
28. **How does TRACENEST verify notice provenance?** Every notice links to an external official source URL validated as safe `http:`/`https:`, and admin publication writes immutable audit logs.
29. **What test runner does the project use?** Node's built-in `node:test` and `node:assert/strict` executed via `tsx --test`.
30. **What does `npx eslint firestore.rules` verify?** Syntax and security-rule correctness using `@firebase/eslint-plugin-security-rules`.

---

## 4. Intermediate Interview Questions (30)

1. **Walk through how `AuthContext.tsx` bridges Firebase Auth and Express API sessions.** When Firebase Auth signs in, `apiFetch` retrieves a Firebase ID token (`user.getIdToken()`) and sends it as `Authorization: Bearer ...`; in API/Demo modes, Express issues an HMAC-signed `HttpOnly` cookie and Bearer token verified by `src/server/auth.ts`.
2. **Why does TRACENEST avoid using LLMs for recall matching?** LLMs are stochastic and can hallucinate model similarity or miss serial ranges; `matchingEngine.ts` gives deterministic, reproducible, unit-tested priority outcomes (`confirmed > potential > none`).
3. **How does `RouteMetadataManager.tsx` work in a Single-Page Application?** Mounted inside `<BrowserRouter>`, it listens to `location.pathname`, calls pure `resolveRouteMetadata()`, and updates `document.title`, `meta[name="description"]`, `meta[name="robots"]`, `og:url`, and `link[rel="canonical"]`.
4. **Why split `graphPhysics.ts` out of `EvidenceTrustGraph.tsx` and `KnowledgeGalaxy3D.tsx`?** Pure spring ODE integration (`stepSpring1D`, `stepSpringVec3`) and pulse harmonics can be unit-tested in milliseconds in Node without WebGL or jsdom overhead.
5. **How do the 3D/SVG graph components animate at 60fps without bogging down React?** Refs (`SVGGElement`, `THREE.Mesh`) mutate DOM attributes and Three.js matrices inside `requestAnimationFrame` directly, completely bypassing React reconciliation during animation ticks.
6. **Explain `vite.config.ts` Rollup `manualChunks` optimization.** Splitting `vendor-react`, `vendor-motion`, `vendor-icons`, `vendor-query`, `vendor-three`, `vendor-charts`, `vendor-firebase`, and `vendor-export` reduced the initial `index` chunk from ~814 KB to 279 KB while keeping heavy 3D/chart libs lazy-loaded.
7. **Why does `vite.config.ts` have a `copy-unbundled-src-assets` plugin?** Root-relative image URLs like `/src/assets/images/...` must still exist at matching paths inside `dist/src/assets/` after Vite builds production output.
8. **How does `DashboardQuickActionDrawer` support Undo after bulk import?** `importMutation` returns the exact array of created `Product` IDs; clicking Undo invokes `removeProductRecord()` for each created ID and invalidates TanStack Query caches.
9. **How is CSRF prevented on cookie-authenticated Express mutations?** `server.ts` inspects `Origin` and `Sec-Fetch-Site` on `POST`/`PUT`/`PATCH`/`DELETE` when cookie auth is used without Bearer headers, blocking cross-origin writes with `403`.
10. **What prevents untrusted sites from abusing CORS on `/api/*`?** `server.ts` maintains an explicit `allowedOrigins` set (`APP_URL`, `localhost:3000`, `127.0.0.1:3000`) and omits `Access-Control-Allow-Origin` for unknown origins.
11. **How does `bulkImport.ts` handle CycloneDX and SPDX SBOMs alongside CSV?** It sniffs JSON BOM structures (`bomFormat === 'CycloneDX'` or `spdxVersion`), extracts component names/versions/suppliers into `ProductDraft`s, deduplicates against existing Vault items, and previews ready vs duplicate vs error counts before committing.
12. **How are `PublicPassportPage` records privacy-sanitized?** `shareProductPassport()` generates a random `shareId` and stores only fields toggled `true` in `PassportShareSettings`—keeping internal notes, private UIDs, and full serials hidden if disabled.
13. **Explain the state lifecycle of `EvidenceTrustGraph`.** Nodes are classified into verification tiers (`verified`, `unverified`, `missing_evidence`, `risk`, `informational`); selecting or hovering a node triggers spring attraction/scale targets toward focus while highlighting connected provenance edges.
14. **How do `ProductRecallTrendsChart` (`6M/12M/24M`) and `CategoryRecallRiskChart` derive real data?** `buildProductRecallTrendsOverTime()` buckets published notices chronologically by month and overlays cumulative counts + matched Vault exposure; `buildCategoryRecallRiskDistribution()` groups Vault statuses and active notices per product category and computes `riskSharePct`.
15. **What protects AI endpoints from prompt injection and oversized payloads?** `detectPromptInjection()` inspects user inputs server-side, Express JSON limit + `413` handler bounds payload sizes, and strict Zod schemas reject unexpected shapes with `400`.
16. **How does `LiveVoiceAudioPanel.tsx` connect to `/ws/live` securely?** It checks that the user is signed in, attaches their active API or Firebase ID token on the WebSocket upgrade request, and streams PCM audio frames bounded to 512 KB.
17. **What happens if `GEMINI_API_KEY` is unset in an environment?** Deterministic local endpoints (`explain-notice` grounded fallback, `semantic-search` vector/lexical fallback, `Report Studio` template synthesis) still function while clearly indicating fallback/unconfigured status rather than crashing.
18. **How does `ThemeContext.tsx` avoid a flash of wrong theme on page load?** An inline IIFE in `<head>` of `index.html` reads `localStorage` (`tracenest_theme`, `tracenest_environment_preset`, `tracenest_ui_density`) and applies `.dark` and `data-*` attributes synchronously before first paint.
19. **Why is `MotionConfig reducedMotion="user"` wrapped around `<App />`?** It respects OS-level `prefers-reduced-motion` across all `motion/react` transitions automatically alongside the app's manual `Reduced Motion` toggle.
20. **How does `AdminCommandPage` enforce server-side authority?** Even though `RequirePrivileged` hides admin UI routes client-side, every privileged Express route calls `requirePrivileged` middleware checking verified token role (`admin` or `reviewer`), and `firestore.rules` double-enforces it at the database layer.
21. **How does `vaultScanner.ts` parse scanned codes?** `parseScannedQrOrBarcode()` extracts GTINs, GS1 Digital Link URLs (`/01/<gtin>/10/<batch>/21/<serial>`), JSON payloads, or passport share URLs cleanly.
2. **Why is `express.static(distDir)` only active in production?** In development (`NODE_ENV !== 'production'`), Vite's middleware handles module resolution and CSS compilation dynamically.
23. **How are `auditLogs` protected against tampering?** `firestore.rules` explicitly specifies `allow update, delete: if false` on `/auditLogs/{logId}`—even admins cannot alter or erase past audit records.
24. **How does `api.test.ts` spin up isolated integration tests?** `startTestServer()` boots `createApp()` on an ephemeral OS port (`listen(0)`), tests real HTTP + WebSocket requests end-to-end, and shuts down cleanly in `finally`.
25. **Why does TRACENEST use `tabular-nums` on telemetry metrics?** Monospace-aligned figure widths prevent jitter when counters, charts, or countdowns update.
26. **How are `NotificationItem` records deduplicated?** Generating a recall alert checks existing notifications matching `(userId, productId, noticeId)` so repeated re-scans don't flood the inbox.
27. **What does `evaluateOptionalNotificationIntegrations()` return when Twilio/Resend/SMTP vars are empty?** Returns structured `{ configured: false, enabled: false, status: 'Not Configured', reason: ... }` objects surfaced transparently on `/api/health` and `/settings`.
28. **How does `KnowledgeGalaxy3D` handle accessibility for keyboard/screen-reader users?** Alongside 3D WebGL nodes, it offers a one-click `2D Fallback` and structured `List View` with search-to-focus, cluster isolation, and 2-hop BFS path tracing (`traceGalaxyNeighborhoodPath`).
29. **What security headers does Express set?** `X-Content-Type-Options: nosniff`, `Cache-Control: no-store` on `/api/*`, disables `X-Powered-By`, and configures `Referrer-Policy`.
30. **Why were `Error 400 / 413` handlers added explicitly in Express error middleware?** To guarantee malformed JSON (`SyntaxError`) or oversized uploads return structured JSON errors rather than Express HTML stack traces.

---

## 5. Advanced Interview Questions (20)

1. **How does `validateUploadedMedia()` defeat spoofed extensions and XSS vector uploads?** Instead of trusting `Content-Type` headers or filenames, it decodes raw binary headers and validates magic byte signatures (e.g., `89 50 4E 47` for PNG, `FF D8 FF` for JPEG, `%PDF-` for PDF, `RIFF...WAVE` for WAV) while explicitly blocking active payloads (`image/svg+xml`, HTML, JS)—returning `400` if bytes disagree with declared MIME.
2. **Explain how `/ws/live` authenticates WebSocket upgrades in `server.ts` & `src/server/liveWs.ts`.** Standard Express `req` middleware doesn't run on `upgrade` events. Instead, the HTTP server's `upgrade` listener parses cookies/Bearer tokens/query auth via shared `parseActorFromToken()` (supporting both HMAC session tokens and Firebase Admin `verifyIdToken`), checks `isAllowedLiveOrigin()`, rejects bad upgrades directly on the raw TCP socket (`HTTP/1.1 401` / `403`), and enforces `maxPayload = 2 MB` + `512 KB` audio frame caps.
3. **Why did headless Chromium stall on Three.js WebGL scenes before software-WebGL adaptation?** Headless Chromium uses SwiftShader CPU rasterization. Continuous `requestAnimationFrame` loops back-to-back starve the main thread and block Playwright screenshots/actions. Detecting `/SwiftShader|llvmpipe|softpipe/i` via `WEBGL_debug_renderer_info` and throttling rendering with `gl.fenceSync` / `afterDraw()` pacing guarantees responsive interaction without degrading real GPU performance.
4. **Compare Firestore `firestore.rules` enforcement vs `server.ts` validation.** `firestore.rules` enforces data invariants directly at Google Cloud's storage edge (strict `hasOnly(...)` field allowlists preventing shadow-field injection, regex path ID checks `^[a-zA-Z0-9_\-]+$`, bounded arrays `<= 25`, `request.time` timestamp locks, immutable `/auditLogs`), while `server.ts` enforces equivalent Zod + scrypt + HMAC guarantees for API/demo requests.
5. **How does `stepSpring1D()` ensure numerical stability under variable frame `dt`?** Frame delta `dtSec` is clamped (`Math.min(0.05, Math.max(0.004, ...))`) before semi-implicit Euler integration (`a = -k*(x - target) - d*v; v += a*dt; x += v*dt`), preventing spring explosion if a background tab pauses and resumes with a huge `dt`.
6. **How would you migrate `src/server/store.ts` from JSON file persistence to PostgreSQL/Cloud SQL with zero API contract changes?** Implement the exact store interface (`getProducts`, `upsertProduct`, `registerUser`, etc.) backed by parameterized SQL queries + connection pooling (e.g., `pg` + Drizzle), enforce row-level ownership filters in `WHERE user_id = $1`, and add database transactions around multi-record updates like notice publication + alert fan-out.
7. **Analyze the trade-offs of `React.lazy()` across 23 routes vs preloading.** Lazy routes slash initial landing JS parse/compile time (critical for mobile Time-To-Interactive), with the minor trade-off of a brief `<RouteFallback />` on first visit to an uncached route—mitigated by browser HTTP caching and optional hover prefetching if needed.
8. **How does `traceGalaxyNeighborhoodPath()` avoid infinite loops on cyclic BOM/supplier graphs?** Uses Breadth-First Search (BFS) with a `visited` Set and bounded `maxDepth` (`<= 2` hops), collecting both traversed `nodeIds` and `edgeIds` deterministically.
9. **What happens if a user upgrades their `email` claim or tries role escalation during registration?** `registerSchema` ignores/rejects client-supplied roles in `server.ts` (always initializing `consumer`), and `firestore.rules` explicitly forbids creating `/users/{uid}` with `role != 'consumer'` or modifying `role` unless already a verified admin.
10. **Why must `scryptSync` salts and `timingSafeEqual` be used for password verification?** Random per-user salts prevent rainbow table attacks, `scrypt` imposes memory-hard brute-force cost, and `timingSafeEqual` prevents timing side-channel leaks.
11. **How does `docParser.ts` safely extract DOCX/PPTX/XLSX text without external native binaries?** Uses `jszip` to read compressed OpenXML (`word/document.xml`, `ppt/slides/*.xml`, `xl/sharedStrings.xml`), extracts structured text nodes with entity decoding, and caps archive size/entries to avoid zip-bomb decompression DoS.
12. **How would you handle multi-instance horizontal scaling on Cloud Run for sessions and store?** Set persistent `SESSION_SECRET` across replicas (so HMAC cookies validate on any instance) and back shared mutable state strictly with Cloud Firestore or Cloud SQL rather than instance-local filesystem JSON.
13. **Explain the 4-layer defense against prompt injection on `/api/ai/*`.** (1) `detectPromptInjection()` screens untrusted text; (2) system instructions isolate untrusted product/document text inside delimited data blocks; (3) Zod schemas validate structured JSON responses; (4) AI output never writes directly to consumer recall status without human or deterministic approval.
14. **How does `Brand`/`Product` bulk import handle partial duplicate batches idempotently?** `parseBulkImportInput()` partitions incoming rows into `validDrafts`, `duplicates` (already in Vault by key identifiers), and `errors`, committing only non-duplicate valid rows while reporting exact counts.
15. **How do you prevent XSS when rendering user-entered product notes or AI Markdown reports?** React's JSX escaping handles all text interpolation safely without `dangerouslySetInnerHTML`, external URLs pass protocol checks (`http:`/`https:` only, blocking `javascript:`), and PDF/CSV exports sanitize leading control/formula prefixes.
16. **How does `RouteMetadataManager` balance SEO discoverability vs user privacy?** Public resources (`/`, `/radar`, `/radar/:id`, `/trustscan`) expose `index, follow` + OpenGraph + Schema.org `WebApplication` JSON-LD, while user data routes (`/dashboard`, `/vault/*`, `/passport/:id`, `/admin`, `404`) inject `noindex, nofollow` dynamically and are blocked in `robots.txt`.
17. **What race conditions could happen on dashboard multi-query loading, and how are they avoided?** `DashboardPage` uses parallel TanStack Query hooks keyed by `user?.uid`; mutations invalidate specific query keys (`['products', uid]`, `['notifications', uid]`) atomically rather than mutating stale local copies, preventing cache drift across tabs/drawers.
18. **How would you add rate limiting per authenticated user rather than just per IP?** Extend the Express rate-limiter key generator to key on `actor.uid` when authenticated (falling back to normalized `req.ip` behind trusted proxies) backed by Redis or MemoryStore TTL buckets.
19. **Why is `afterDraw()` + `gl.fenceSync` superior to naive `setTimeout` when running software WebGL?** Polling `SYNC_GPU_COMMANDS_COMPLETE` waits until SwiftShader finishes rasterizing the current frame before queueing the next, preventing unbounded command buffer buildup and browser OOM/hangs.
20. **How do you ensure a feature edit doesn't silently break `firestore.rules`?** Any change to document schemas in `firebase-blueprint.json` or Firestore queries must be checked against `firestore.rules` key/size constraints and validated with `npx eslint firestore.rules`.

---

## 6. Architecture, Security & Debugging Challenges Encountered (Real Fixes)

1. **Unauthenticated WebSocket Upgrade & Missing Origin Check on `/ws/live`**:
   - *Diagnosis*: Standard Express middleware doesn't guard raw HTTP `upgrade` sockets.
   - *Fix*: Extracted `parseActorFromToken()` into `src/server/auth.ts`, verified HMAC + Firebase Admin tokens during upgrade in `src/server/liveWs.ts`, enforced allowlisted `Origin` (`403`) and bounded payload frames (`512 KB`). Added dedicated regression tests in `src/server/api.test.ts`.
2. **Active-Script Upload Bypass Risk (`image/svg+xml` / Spoofed Headers)**:
   - *Diagnosis*: Relying on declared MIME headers allows disguised scripts or mismatched payloads into AI media routes.
   - *Fix*: Added `validateUploadedMedia()` magic-byte inspection in `server.ts`, blocking SVG/HTML/JS and verifying real file headers across all AI upload/media routes.
3. **Oversized Initial Entry JS Bundle (~814 KB)**:
   - *Diagnosis*: Core React, Motion, Lucide, and TanStack Query were bundled together in `index-*.js`, plus 23 pages loaded eagerly.
   - *Fix*: Converted workspace pages to `React.lazy()` in `src/App.tsx` and partitioned vendor chunks cleanly in `vite.config.ts`, reducing `index-*.js` by ~66% down to 279 KB.
4. **Silent Wildcard Redirect Masking 404 Errors & Missing Private-Route Crawl Guard**:
   - *Diagnosis*: `<Route path="*" element={<Navigate to="/" replace />} />` silently redirected broken URLs to `/`, and private pages inherited `index.html`'s default indexing posture.
   - *Fix*: Implemented `NotFoundPage.tsx`, `routeMetadata.ts`, `RouteMetadataManager.tsx`, and `public/robots.txt`.
5. **Playwright Dev Mode `"networkidle"` Timeout**:
   - *Diagnosis*: In headless verification on Vite dev + Firebase background channels, `waitUntil: "networkidle"` stalled for 30s waiting for idle sockets.
   - *Fix*: Switched verification scripts to `waitUntil: "domcontentloaded"` paired with deterministic `waitForSelector()` assertions on rendered charts and controls.

---

## 7. Honest Explanation of AI-Assisted Development
If asked in an interview how AI tools contributed to building this project:
> "I used AI engineering tools to accelerate boilerplate scaffolding and multi-module UI/visualization implementation across the 12 domains, while maintaining direct engineering ownership of architecture, correctness, security, and verification. Specifically, I audited every API boundary, wrote/enforced deterministic unit and API integration tests (`183 / 183` passing in `tsx --test`), caught and fixed real security gaps (such as authenticating `/ws/live` upgrades and magic-byte upload checks), tuned Vite bundle splitting and software-WebGL throttling, and verified interactive journeys end-to-end in headless Chromium across desktop and mobile viewports."

---

## 8. Practical Coding Challenges (Practice Drills)
1. **Challenge 1**: Write a pure function `computeBatchCoverageGap(products)` that returns categories ordered by highest missing `batchNumber` percentage—then add unit tests using `node:assert/strict`.
2. **Challenge 2**: Extend `validateUploadedMedia()` in `server.ts` to detect and reject disguised ZIP/executable headers (`PK` / `MZ` / `ELF`) uploaded with `image/jpeg` headers.
3. **Challenge 3**: Add a `focusNextRiskNode()` keyboard shortcut (`n`) inside `EvidenceTrustGraph.tsx` cycling through `trustTier === 'risk'` nodes cleanly without breaking text inputs.

---

## 9. Live Demo Checklist
- [ ] Run `npm test` and confirm `183 / 183` pass before starting.
- [ ] Run `npm run dev` on port `3000`; verify `/api/health` returns `status: "ok"`.
- [ ] Show Landing Page (`/`) → Light/Dark theme switch → Legal modal Escape dismiss.
- [ ] Show 404 recovery (`/missing-page`) → Return Home.
- [ ] Click **Demo Consumer Vault** (`/login`) → Nexus Dashboard (`/dashboard`).
- [ ] Collapse/expand Left & Right Side Panels (`Safety Rail` / `Portfolio Rail`).
- [ ] Open **Quick Actions Drawer** → Import fresh sample pack → Generate Rapid QR Passport → Run Scoped Safety Scan.
- [ ] Show **Product Recall Trends Over Time** (`6M/12M/24M`) & **Recall Risk Distribution by Product Category** (Bar vs Exposure Share).
- [ ] Show **Supply Chain → Evidence & Contradictions** (`EvidenceTrustGraph` spring physics & pulse) and **Product Galaxy 3D** (`KnowledgeGalaxy3D`).
- [ ] Open `public/tracenest.html` offline edition link from `/settings` to demonstrate zero-backend resilience.
