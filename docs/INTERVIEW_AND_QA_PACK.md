# TRACENEST Interview, Review & Q&A Preparation Pack

A structured technical study pack covering TRACENEST's architecture, deterministic safety matching, security model, offline architecture, debugging techniques, and presentation scripts.

---

## Part 1 — 30 Beginner / Fundamental Questions

1. **What problem does TRACENEST solve?**
   - It helps owners maintain structured product records (model, serial, batch, warranty) and match them against verified safety/recall notices with direct links to issuing authorities.
2. **Why does TRACENEST have both a React/Express app and `public/tracenest.html`?**
   - The full-stack app supports multi-user auth, Cloud Firestore, RBAC, and server-side AI, while `public/tracenest.html` works completely offline from a single HTML file using `localStorage`.
3. **What is the difference between a Confirmed Identifier Match and a Potential Match?**
   - Confirmed means an exact normalized batch, lot, serial/range, or unrestricted model matches; Potential means identifiers overlap partially (e.g., brand + product name, or model matches without a required batch number).
4. **Why must TRACENEST never use AI to decide recall matches?**
   - LLMs are probabilistic and can hallucinate model codes; safety matching must be 100% deterministic, repeatable, and explainable by exact rule IDs.
5. **What does "Zero Pill Overload" or clean status signaling mean in the UI?**
   - Status is communicated cleanly with consistent labels and subtle semantic borders (`StatusSignals.tsx` / `.tag-box`) instead of cluttering screens with dozens of bright rounded pill badges.
6. **Where are product identifiers stored in the standalone HTML version?**
   - Inside the browser's `localStorage` under the key `tracenest_v10_workspace`.
7. **Why does TRACENEST preserve leading zeros in serial and batch numbers?**
   - Identifiers like `"004982"` would become `"4982"` if converted to JavaScript numbers, breaking exact recall matches. `normalizeIdentifier()` treats them strictly as uppercase strings.
8. **What happens if a recall notice is in `draft` status in the full-stack app?**
   - It is hidden from consumers and excluded from `evaluateProductAgainstAllNotices()` until a `reviewer` or `admin` verifies its official source URL and sets `status: 'published'`.
9. **What frontend framework and build tool power the main web app?**
   - React 19 with TypeScript and Vite 8.
10. **What styling framework does the React frontend use?**
    - Tailwind CSS v4 (`@tailwindcss/vite`).
11. **What library handles client-side routing in the React app?**
    - `react-router-dom` v7.
12. **How does the standalone HTML app support Dark and Light themes without frameworks?**
    - Via CSS Custom Properties defined on `[data-theme="dark"]` and `[data-theme="light"]` toggled on `<html>` and `<body>`.
13. **What keyboard shortcut opens the Command Palette in both editions?**
    - `Ctrl + K` (Windows/Linux) or `Cmd + K` (macOS).
14. **How do you quickly focus global search in `public/tracenest.html`?**
    - Press `/` when not typing inside an input/textarea/select.
15. **What does `esc()` do in `public/tracenest.html`?**
    - It HTML-escapes `&`, `<`, `>`, `"`, and `'` before rendering any user-entered string inside template literals to prevent Cross-Site Scripting (XSS).
16. **Why does `SettingsPage.tsx` include links to `/tracenest.html`?**
    - So users in the full-stack workspace can open or download the standalone offline V10.0 HTML file with one click.
17. **What is a Digital Product Passport?**
    - A consolidated record for one physical product combining technical IDs, warranty status, safety notice matches, maintenance logs, and ownership timeline.
18. **What fields are hidden on the public QR share view (`/passport/:shareId`)?**
    - Private ownership details like `serialNumber`, `purchasePrice`, `seller`, and personal `notes` are always omitted.
19. **What is Zod used for in `server.ts`?**
    - Runtime validation of incoming JSON request bodies (`req.body`) before processing or persisting data.
20. **What does `/api/health` return?**
    - HTTP `200` with `{ status: "ok", service: "tracenest-api", timestamp }`.
21. **How are passwords stored in the API store?**
    - Salted and hashed with Node's `crypto.scrypt` (`src/server/auth.ts`), never stored in plaintext.
22. **Why is `GEMINI_API_KEY` stored only on the server?**
    - Bundling API keys in Vite `VITE_*` client env vars would leak them to anyone opening browser DevTools.
23. **What is the role of `npm run lint` in this project?**
    - It executes `tsc --noEmit` to catch TypeScript type errors without emitting build files.
24. **Which test runner executes all unit and API tests?**
    - Node.js built-in `node:test` runner invoked via `tsx --test` (`npm test`).
25. **Why are sample safety notices labeled as Sample Seed / Demonstration Data?**
    - For honesty and legal clarity—users must know seed records are fictional/illustrative examples, not live government certification feeds.
26. **What does "No Matching Notice Found" NOT mean?**
    - It does not guarantee a product is 100% safe or defect-free; it only means no matching notice exists in TRACENEST's current verified registry.
27. **What does the Recall Action Tracker track?**
    - Step-by-step consumer resolution progress from alert receipt through notice review, identification, manufacturer request, and resolution/closure.
28. **How does the standalone app prevent data loss when `localStorage` is corrupted?**
    - `loadInitialState()` catches `JSON.parse` or schema validation errors, shows a clear recovery banner, and loads a clean fallback state without erasing unreadable payload until the next user save.
29. **What export formats does `public/tracenest.html` support?**
    - Full workspace JSON backup, Products CSV (RFC 4180 escaped), Notices CSV, and single Product Passport JSON.
30. **What happens if a user uploads a 10 MB file into the standalone JSON importer?**
    - `parseImportJsonFile()` checks `file.size > 5 * 1024 * 1024` and rejects it immediately before parsing.

---

## Part 2 — 30 Intermediate Technical Questions

1. **Explain the exact priority order in `evaluateProductAgainstNotice` (`src/lib/matchingEngine.ts`).**
   - Rule 1 checks normalized `batchNumber` (`confirmed_match`); Rule 2 checks `modelNumber` (either `confirmed_match` if notice has no batch scope, `potential_match` if product lacks batch, or `no_match` if product batch differs); Rule 3 checks `serialNumber` exact/range (`confirmed_match`); Rule 4 checks compatible brand + shared product-name token (`potential_match`).
2. **Why does Rule 2 return `no_match` when a product's model matches AND its recorded batch is NOT in the notice's `affectedBatches`?**
   - Because when a notice explicitly scopes a recall to specific production batches, a different recorded batch proves that unit is outside the affected scope—avoiding false alarms.
3. **How does `parseSerialRange` handle alphanumeric serial bounds like `SN-00100..SN-00500`?**
   - It splits on `-`, `..`, or `TO`, extracts the leading alphabetic prefix and trailing integer, verifies the prefixes match and `start <= end`, and compares the numeric suffix.
4. **How does notification deduplication work in `src/lib/security.ts` and `public/tracenest.html`?**
   - A composite `dedupeKey` (`${ownerId}:${productId}:${noticeId}:${matchStatus}` on server; `${type}|${productId}|${noticeId}|${suffix}` in standalone HTML) prevents inserting duplicate unread/read alerts across repeated match runs.
5. **What is a `Partitioned` cookie and why did we add it to `setSessionCookie()` in `src/server/auth.ts`?**
   - In embedded iframe previews (cross-site HTTPS contexts), Chrome CHIPS blocks unpartitioned third-party cookies; adding `SameSite=None; Secure; Partitioned` over HTTPS preserves `HttpOnly` session cookies cleanly.
6. **How does `server.ts` prevent role self-escalation during registration?**
   - `registerSchema` only accepts `email`, `displayName`, and `password`; `store.registerUser()` forces `role: 'consumer'` unless matched by `ADMIN_EMAIL` bootstrap logic (`resolveBootstrapRole`).
7. **Why does `/api/ai/explain-notice` validate `inlineNotice` with `inlineNoticeSchema` even though `noticeId` exists?**
   - When the frontend passes an inline `notice` object (or an unknown caller hits the endpoint without a stored `noticeId`), skipping Zod validation caused `notice.affectedModels.join()` inside `gemini.ts` to throw an unhandled `TypeError` (`500`). Zod rejects malformed payloads with HTTP `400`.
8. **How does `AuthContext.tsx` support three authentication modes seamlessly?**
   - It manages `'firebase'`, `'api'`, and `'demo'` modes; Firebase handles Google Sign-In with ID tokens, API mode uses `HttpOnly` cookie/Bearer tokens on Express, and Demo mode populates a client sandbox without mutating server records.
9. **Why does `vite.config.ts` copy `src/assets` into `dist/src/assets` during build?**
   - Because product/hero artwork paths are referenced dynamically or statically in components/seed data and need deterministic output paths in `dist/` for production serving.
10. **Explain how `parseSbomJson()` in `src/lib/apex.ts` handles both CycloneDX and SPDX.**
    - It parses JSON safely, detects `bomFormat === 'CycloneDX'` (`components`, `dependencies`) vs. `spdxVersion` (`packages`, `relationships`), normalizes components into a shared `SbomComponent[]` interface with licenses and PURLs, and throws structured validation errors on empty or unknown documents.
11. **What algorithm powers `diffRegulationVersions()` in `src/lib/apex.ts`?**
    - A Longest Common Subsequence (LCS) line/clause dynamic programming diff comparing normalized text arrays to classify each clause deterministically as `added`, `removed`, or `unchanged`.
12. **How does `buildBomTree()` in `src/lib/titan.ts` prevent infinite loops on corrupted parent references?**
    - It tracks visited node IDs per recursion path (`ancestors: Set<string>`), breaking cycles safely if a child references an ancestor (`parentId`).
13. **How does `computeDigitalThreadImpact()` traverse an Engineering Change Order (ECO)?**
    - Starting from `targetBomIds` and `targetRequirementIds`, it walks **up** the BOM tree to affected parent assemblies, finds linked `EngineeringRequirement` records, gathers linked `RegulatoryDocument` rules, and links matching `SbomComponent` nodes.
14. **Why does `PublicPassportPage.tsx` fetch `/api/passports/:shareId` without requiring login, and how is privacy maintained?**
    - QR codes are meant to be scanned by third parties (technicians, buyers, service centers). The server constructs a sanitized `PublicProductPassport` via `buildPublicPassportPayload()` honoring per-field `PassportShareSettings` and stripping private identifiers.
15. **How does `apiRateLimiter` vs. `aiRateLimiter` protect `server.ts`?**
    - Separate sliding-window in-memory rate limiters apply tighter quotas on expensive Gemini AI endpoints (`aiRateLimiter`) and auth routes (`authRateLimiter`) than general reads.
16. **How does `isValidHttpUrl()` in `src/lib/security.ts` block SSRF and XSS vectors?**
    - It rejects non-HTTP(S) schemes (`javascript:`, `data:`, `file:`) and blocks localhost, loopback (`127.0.0.1`, `::1`), and RFC 1918 private IP ranges (`10.*`, `192.168.*`, `172.16-31.*`).
17. **Explain how `firestore.rules` stops "Shadow Field Injection".**
    - Using `request.resource.data.keys().hasOnly([...])` on create/update rules so attackers cannot smuggle unexpected privilege flags like `isVerifiedSafe: true` into user-owned documents.
18. **Why do `/auditLogs/{logId}` rules forbid both `update` and `delete` even for `admin`?**
    - Security compliance requires an append-only immutable audit trail (`allow update, delete: if false;`) so no actor can erase history after the fact.
19. **How does `CommandPalette` work in both the React app and `public/tracenest.html`?**
    - Both dynamically combine static navigation screens, global actions (theme toggle, safety recheck), and live workspace items (products, notices) into a keyboard-navigable (`ArrowUp`, `ArrowDown`, `Enter`, `Escape`) filtered listbox.
20. **Why did we compact mobile header actions and hide `.tn-mobile-toggle` with `@media (min-width: 1024px)` in `public/tracenest.html`?**
    - At `1440px`, the sidebar close button (`×`) had leaked visually because its `.btn-icon` class had `display: inline-flex` overriding `.tn-mobile-toggle`'s `display: none`; at `390px` mobile width, full button labels compressed `#header-title` too narrowly.
21. **How did you fix overlapping nodes in `renderProductGalaxySvg()`?**
    - Switched from tight fixed concentric offsets to a wider `880x470` viewBox, placed category hubs on an inner ellipse (`rx: 145, ry: 96`), and projected sibling products radially outward along bounded sector angles with staggered radii (`rx: 295..323, ry: 182..200`).
22. **Why does `public/tracenest.html` use a `9-check non-mutating diagnostics suite`?**
    - Calling `runBuiltInDiagnostics()` tests `localStorage`, schema integrity, ID uniqueness, orphan references, matching rules, warranty math, alert deduplication, and import validation on isolated temporary fixtures without altering user workspace data.
23. **How does `validateProductForm()` handle duplicate serial warnings vs. hard errors?**
    - Missing required fields or inverted warranty dates (`expiry < start`) return blocking `errors`, while matching an existing product's `brand + serialNumber` emits a non-blocking `warning` banner so legitimate multi-record workflows aren't trapped.
24. **Why does `server.ts` call `express.json({ limit: '8mb' })`?**
    - Product label/invoice extraction accepts base64-encoded images up to ~6 MB inside JSON bodies, while keeping an explicit payload ceiling to avoid memory exhaustion DoS.
25. **How does `src/server/api.test.ts` test Express routes quickly without binding fixed ports?**
    - `createApp({ persistPath: null })` creates an isolated in-memory Express instance bound to port `0` (ephemeral OS-assigned port) via `http.createServer(app)` and closes cleanly in `finally`.
26. **Why does Vite output a chunk-size warning above 500 kB during `npm run build`?**
    - Bundling `react`, `recharts`, `firebase`, `lucide-react`, and `motion` into a single vendor chunk produces ~2.3 MB JS (~640 kB gzipped); dynamic `import()` route splitting is noted on the optimization roadmap.
27. **Why do Playwright tests avoid `waitUntil: "networkidle"` on the live dev server?**
    - Vite HMR / Firestore / SSE connections keep persistent sockets open, causing `networkidle` to time out; waiting for `"domcontentloaded"` plus explicit DOM selectors (`waitForSelector`) is reliable.
28. **How does `csvEscape()` protect CSV exports from broken columns?**
    - Values containing `,`, `"`, `\r`, or `\n` are wrapped in double quotes with internal quotes doubled (`""`) per RFC 4180.
29. **How is the Standalone HTML edition exposed inside the React app?**
    - Placed in `public/tracenest.html` (auto-copied to `dist/tracenest.html` by Vite) and linked from `SettingsPage.tsx` with both an **Open Offline App** link and a `download="tracenest.html"` button.
30. **What does `npx eslint firestore.rules` verify that `tsc --noEmit` cannot?**
    - `@firebase/eslint-plugin-security-rules` parses Cloud Firestore security expressions to catch rule syntax mistakes, unguarded matches, and anti-patterns in `.rules` files.

---

## Part 3 — 20 Advanced Architecture, Security, Scaling & Trade-Off Questions

1. **Explain the architectural trade-off between `src/server/store.ts` (JSON/memory store) and Cloud Firestore.**
   - `store.ts` enables zero-setup local execution, instant CI/API testing (`persistPath: null`), and email/password auth without requiring external GCP billing, whereas Cloud Firestore gives Google-authenticated users distributed persistence enforced by `firestore.rules`. The abstraction boundary would allow swapping `store.ts` for PostgreSQL/Cloud SQL or Admin SDK Firestore in multi-replica production.
2. **If TRACENEST scaled to 500,000 products and 10,000 notices, what fails in the current $O(P \times N)$ matching loop and how do you redesign it?**
   - Scanning every product against every notice on every write becomes $5 \times 10^9$ comparisons. The fix is inverted indexing: normalize `affectedModels`, `affectedBatches`, `affectedLots`, and `brand` into hash/lookup buckets (or SQL GIN/B-tree indexes) so new products only query candidate notices matching their normalized identifiers ($O(1)$–$O(\log N)$).
3. **Why can't HMAC `verifySessionToken` alone defend against stolen cookies if a token must be revoked immediately on role change?**
   - Stateless HMAC tokens remain valid until `exp` unless checked against state. `src/server/auth.ts` maintains an in-memory `revokedTokens` set (`jti` revocation) on logout and resolves current user roles dynamically via `lookupRoleByUid` on every request, ensuring an admin downgrade takes effect immediately.
4. **How would you move `revokedTokens` and rate limiters (`apiRateLimiter`, `aiRateLimiter`) out of single-process memory?**
   - Back both with Redis (sliding-window sorted sets or `INCR`/`EXPIRE` for rate limits, TTL key entries for revoked `jti`s) so horizontal Express replicas share consistent state.
5. **Analyze the failure modes of `POST /api/ai/explain-notice` and how each HTTP status behaves.**
   - `400`: Malformed inline `notice` fails Zod validation. `403`: Unprivileged consumer requests AI explanation of an unpublished notice. `404`: `noticeId` missing and no inline notice supplied. `502`: Missing `GEMINI_API_KEY` or upstream Gemini API failure—surfaced safely without crashing Express.
6. **Why does TRACENEST maintain two distinct matching implementations (`src/lib/matchingEngine.ts` vs. embedded inside `public/tracenest.html`), and how do you keep them consistent?**
   - `public/tracenest.html` must remain 100% self-contained with zero ES module imports or bundler dependencies, so logic is embedded inline. Consistency is enforced via aligned rule priorities, fixture parity tests, and the built-in 9-check diagnostics suite inside `tracenest.html`.
7. **Walk through how an attacker might try to bypass `firestore.rules` with a compromised client SDK and which rule pillar stops each attempt.**
   - Spoofed admin role on signup → blocked by `role == 'consumer'` constraint; unverified email claim → blocked by `email_verified == true`; reading other user subcollections → blocked by `uid == userId`; sneaking `isVerifiedSafe` field → blocked by `hasOnly()`; backdating `createdAt` → blocked by `createdAt == request.time`; oversized strings (Denial-of-Wallet) → blocked by explicit `.size()` bounds.
8. **How does `DigitalThreadGraph` (`src/lib/titan.ts`) handle multi-level BOM hierarchies with diamond dependencies or accidental cycles?**
   - `buildBomTree` builds adjacency maps while passing a per-branch `visited` ancestor set to terminate cycles gracefully; `computeDigitalThreadImpact` uses BFS/DFS sets (`Set<string>`) across parent-BOM, child-BOM, requirement, SBOM, and regulation edges to guarantee polynomial termination.
9. **Compare storing `public/tracenest.html` data in `localStorage` vs. `IndexedDB`.**
   - `localStorage` is synchronous, tiny-footprint, and easy to inspect/export as a single JSON blob (`< 5 MB`), fitting households with dozens/hundreds of products. Moving to `IndexedDB` would be necessary if users began storing binary receipt photos or >5,000 products offline.
10. **What happens in `server.ts` CORS middleware when `Origin` header is missing (e.g., `curl`, same-origin navigation, or `node:test` `fetch`)?**
    - Requests without an `Origin` header bypass cross-origin CORS rejection (standard browser behavior: only browsers attach `Origin` on cross-site requests), while browsers sending disallowed origins receive `403` / omitted CORS allow headers depending on environment config.
11. **Why must `generateSelfContainedHtmlDossier()` (`src/lib/titan.ts`) and `public/tracenest.html` never interpolate raw `product.notes` into HTML strings?**
    - Product notes or imported JSON backups can contain `<script>`, `<img onerror=...>`, or SVG payload injections; every interpolated attribute and text node must go through `esc()` (`escapeHtml`).
12. **If a production deployment sits behind a reverse proxy (Cloud Run / Nginx), why does `setSessionCookie` check `req.headers['x-forwarded-proto'] === 'https'`?**
    - TLS terminates at the load balancer/proxy, so Node sees internal HTTP (`req.secure === false`). Checking `x-forwarded-proto` (with Express `trust proxy`) ensures `Secure; SameSite=None; Partitioned` is applied properly in hosted HTTPS environments.
13. **How do you prevent race conditions or double-submit duplicates in form-heavy client apps like `public/tracenest.html`?**
    - Use a submission guard flag (`ui.isSavingForm = true`), disable the submit button (`disabled`), validate synchronously, generate deterministic or unique IDs once, and reset only on validation failure or completion.
14. **Why is `React Hook Form + Zod` paired with `TanStack Query` in the SPA rather than plain `useState` fetches?**
    - Zod schemas share validation boundaries cleanly, React Hook Form avoids unnecessary keystroke re-renders on large product forms, and TanStack Query centralizes caching, loading/error states, and invalidation after mutations (`POST /api/products` → invalidate matches & notifications).
15. **How would you verify that `public/tracenest.html` works in true air-gapped offline conditions (`file://` or disabled network)?**
    - Confirm zero `<link rel="stylesheet" href="http...">`, zero `<script src="http...">`, zero Google Fonts CDN URLs, and test opening the file directly or in Playwright with `page.route('**/*', route => route.abort())` after initial load.
16. **Why does TRACENEST classify regulatory AI drafts and label extractions as `ai_extracted_pending_review`?**
    - OCR/AI extraction can misread characters like `0` vs `O` or `B` vs `8` on curved appliance stickers. Requiring user/reviewer confirmation before committing keeps liability and accuracy human-verified.
17. **What are the risks of `NODE_ENV=production` serving `dist/` directly from `server.ts` vs. a CDN?**
    - Express handles modest traffic cleanly in a single container, while high-scale deployments should put Cloud CDN / Nginx in front of static hashed assets (`dist/assets/*` with long immutable cache headers) and keep `index.html` / `tracenest.html` at `no-cache`.
18. **How does `api.test.ts` catch regressions across authorization boundaries?**
    - It registers two distinct consumers (`Priya` and `Rohan`), tests role-escalation rejection on signup, verifies cross-user IDOR returns `403` on products, cyber SBOMs, and BOM nodes, checks admin approval gates for notices/requirements/ECOs, and asserts `400`/`404` error shapes.
19. **How would you add real CPSC / EU Safety Gate recall feeds safely without breaking the verification model?**
    - Build an external scheduled ingestion worker (`OfficialSource` -> `ingestionMode: 'verified_feed'`) that inserts incoming recalls as `pending_verification` with exact `sourceUrl` and raw payload snapshots, auto-publishing only cryptographically signed/allowlisted official feeds or routing ambiguous records through the Reviewer queue.
20. **How do you evaluate whether a UI change introduced a subtle visual regression in an iframe/responsive layout?**
    - Automate desktop (`1440x900`) and mobile (`390x844`) Playwright passes checking `scrollWidth <= innerWidth`, verifying SVG element bounding boxes (`getBBox()` / `getBoundingClientRect()`) for zero text/node collisions, asserting zero `console.error` events, and visually inspecting actual PNG screenshots.

---

## Part 4 — Architecture, DB, API, Security & Debugging Deep-Dive Q&A

- **DB Schema Evolution**: *"How do you add a new field to `Product` across the whole stack?"*
  → Update `Product` in `src/types/tracenest.ts` → add validation in `server.ts` Zod schemas → update `firestore.rules` `hasOnly` whitelist & type/size assertions → update `firebase-blueprint.json` → update `ProductFormPage.tsx` & `ProductDetailsPage.tsx` → verify with `npm run lint`, `npx eslint firestore.rules`, and `npm test`.
- **Debugging 500s on Express**: *"A user reports a `500` on `/api/ai/explain-notice` with certain client payloads. How do you isolate and fix it?"*
  → Check server stack trace (`notice.affectedModels.join` throws if `notice` lacks array fields) → inspect how `inlineNotice` enters `/api/ai/explain-notice` → wrap unvalidated `inlineNotice` in a Zod `inlineNoticeSchema` returning HTTP `400` → add an integration regression test in `src/server/api.test.ts`.
- **Debugging Responsive CSS Bugs**: *"Why was the mobile drawer `×` close button visible on a 1440px desktop screen?"*
  → `.btn-icon` or `.btn` later in the stylesheet set `display: inline-flex`, overriding `.tn-mobile-toggle`'s earlier `display: none` by cascade order. Wrapping `.tn-mobile-toggle { display: none !important; }` inside `@media (min-width: 1024px)` guarantees desktop hides mobile drawer controls cleanly.

---

## Part 5 — 3 Hands-On Coding Exercises (Interview Simulation)

1. **Task 1 — Serial Range Edge Case (Algorithmic, 15 min)**:
   - Extend `parseSerialRange()` in `src/lib/matchingEngine.ts` to reject inverted ranges (`SN-500..SN-100`) and handle zero-padded serials (`00042` within `00010..00100`) without breaking prefix validation. Verify with `node --test`.
2. **Task 2 — Privacy Whitelist Audit (Security, 15 min)**:
   - Add a `warrantyProvider` toggle (`showWarrantyProvider`) to `PassportShareSettings` (`src/types/tracenest.ts`), enforce it inside `buildPublicPassportPayload()` (`src/lib/lifecycle.ts`), and add a unit test confirming `warrantyProvider` is `undefined` when disabled.
3. **Task 3 — New Diagnostics Check (Standalone HTML, 15 min)**:
   - Add Check #10 to `runBuiltInDiagnostics()` inside `public/tracenest.html` verifying that `csvEscape('a,"b",c')` returns `'"a,""b"",c"'` and verify `10 passed, 0 failed` in Settings.

---

## Part 6 — 60-Second Project Pitch & Honest AI-Assisted Workflow Explanation

### 60-Second Spoken Pitch
> "TRACENEST is a product safety, recall intelligence, and digital passport platform I engineered to solve a simple gap: people throw away receipts and lose track of model and batch codes months before a safety recall happens.
> Unlike generic inventory trackers or probabilistic AI wrappers, TRACENEST uses a strict, deterministic priority matching engine—evaluating normalized batch, model, and serial ranges while preserving leading zeros—to separate confirmed recall matches from potential ones that need inspection. Every notice passes through reviewer verification with a direct link to the issuing authority, while Google Gemini is isolated strictly on the Express backend for label OCR and plain-English consumer explanations.
> On top of the full-stack React, Express, and Firebase application—complete with SBOM Cyber Passports, regulatory diffing, and BOM traceability—I also packaged a zero-dependency single-file offline HTML edition (`tracenest.html`) with local backup/restore and a built-in diagnostics suite."

### Honest Explanation of AI-Assisted Development
- *"I used AI-assisted engineering workflows to accelerate boilerplate scaffolding, UI iteration, and exhaustive test generation, while maintaining direct architectural ownership over the security boundaries, Zod schemas, deterministic matching priorities, Firestore rule invariants, and browser QA verification. Every claim and behavior in the project was verified locally via TypeScript compilation, 33 automated unit/API integration tests, ESLint security-rule checks, and Playwright visual inspections."*

---

## Part 7 — Live Demo Checklist (5-Minute Walkthrough)

1. **Before Starting**: Ensure `npm test`, `npm run lint`, and `npm run build` pass cleanly; run `npm run dev` on port `3000`.
2. **Full-Stack Landing (`http://localhost:3000/`)**: Highlight the clean editorial design, transparency disclosures (`Sample Seed Notice`), and click **Explore Demo Workspace**.
3. **Vault & Deterministic Matching (`/vault` & `/radar`)**: Show why the Electric Kettle is a `Confirmed Identifier Match` (exact batch) while the Power Bank is a `Potential Match` (model matches, batch unrecorded).
4. **Engineering / Cyber / Regulatory (`/engineering`, `/cyber`, `/regulatory`)**: Briefly show CycloneDX SBOM parsing and ECO Digital Thread impact traversal.
5. **Command Palette (`Ctrl/Cmd + K`) & Settings (`/settings`)**: Jump to **Settings**, show the **TRACENEST Standalone Offline Edition (V10.0)** card, click **Open Offline App** (`/tracenest.html`).
6. **Standalone Offline Demo (`/tracenest.html`)**: Switch Dark/Light theme, view **Product Galaxy**, open **Settings & Data → Run Diagnostics Suite** (`9 passed, 0 failed`), and export a JSON backup.
