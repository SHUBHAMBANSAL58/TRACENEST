# Security Summary

**Reviewed Files**: 30 (`server.ts`, `src/server/auth.ts`, `src/server/liveWs.ts`, `src/server/store.ts`, `src/server/docParser.ts`, `src/server/evidenceRoutes.ts`, `src/server/gemini.ts`, `src/lib/security.ts`, `src/lib/dataService.ts`, `src/lib/firebase.ts`, `src/context/AuthContext.tsx`, `src/components/ProductImageFrame.tsx`, `src/components/RecallRadarScope.tsx`, `src/components/ai/LiveVoiceAudioPanel.tsx`, `src/components/ai/MultiTurnChatPanel.tsx`, `src/components/product/EvidenceTrustPanel.tsx`, `src/components/product/ProductUniverseTabs.tsx`, `src/pages/LandingPage.tsx`, `src/pages/DashboardPage.tsx`, `src/pages/ProductFormPage.tsx`, `src/pages/NoticeDetailsPage.tsx`, `src/pages/RecallRadarPage.tsx`, `src/pages/AdminCommandPage.tsx`, `src/pages/RegulatoryCommandPage.tsx`, `src/pages/CyberPassportPage.tsx`, `src/pages/TrustScanPage.tsx`, `firestore.rules`, `firebase-blueprint.json`, `vite.config.ts`, `.env.example`)
**Issues Resolved**: 17

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| SSRF & Internal IP Bypass | `src/lib/security.ts`, `src/server/evidenceRoutes.ts` | 9–97, 74–129 | URL validation allowed IPv6 loopback/mapped (`::1`, `::ffff:127.0.0.1`), CGNAT (`100.64.0.0/10`), `0.0.0.0/8`, embedded credentials, `.local`/`.internal`/single-label hostnames, and raw regex checks in evidence routes. | High | Fixed | Hardened `isValidHttpUrl()` to block private/reserved IPv4 & IPv6 ranges, credentialed URLs, internal suffixes, and single-label intranet hosts; wired into `POST`/`PATCH /api/evidence`. |
| Unverified Bootstrap Admin Escalation | `src/server/auth.ts`, `src/server/store.ts` | 185–216, 518–541 | Local token resolution invoked bootstrap admin promotion without checking email verification on local sessions, and Firebase token handling needed explicit `email_verified === true` enforcement before admin promotion. | High | Fixed | Removed automatic bootstrap promotion from local `tn.` session tokens, enforced `decoded.email_verified === true` before Firebase bootstrap admin promotion, and locked `registerUser()` strictly to `consumer` with `emailVerified: false`. |
| Hardcoded Demo Seed Passwords | `src/server/store.ts` | 200–255 | Seeded consumer/admin accounts in `createInitialState()` carried static fallback passwords directly in source code. | Medium | Fixed | Switched initial demo user password hashes to read `DEMO_CONSUMER_PASSWORD` / `DEMO_ADMIN_PASSWORD` from `process.env` with a fresh random 24-byte hex fallback when unset. |
| ZIP Bomb & XML Entity Parsing | `src/server/docParser.ts` | 10–55 | OpenXML archive extraction unpacked entries without capping entry counts or decompressed byte budgets, and numeric XML entities did not guard out-of-range code points. | Medium | Fixed | Added `loadBoundedZip()` (`MAX_ZIP_ENTRIES = 250`), `readSafeZipText()` (`2 MB` per entry / `8 MB` total budget), and `safeFromCodePoint()` bounds checking. |
| Spoofed Office Upload Signatures | `server.ts` | 380–455, 2900–2960 | `/api/ai/analyze-document` checked image/PDF headers but did not verify ZIP magic bytes (`PK\x03\x04`) for `.docx`/`.xlsx`/`.pptx` uploads or enforce a strict allowed-MIME set. | Medium | Fixed | Added `ALLOWED_DOCUMENT_MIMES`, `BLOCKED_DOCUMENT_EXTENSIONS`, and ZIP signature verification on OpenXML uploads before parsing. |
| Forwarded Host & Origin Spoofing | `server.ts`, `src/server/liveWs.ts` | 305–360, 15–70 | Unvalidated `X-Forwarded-Host` and `Host` headers could influence dynamic allowed-origin comparisons for CORS and WebSocket upgrades. | Medium | Fixed | Added `SAFE_HOST_HEADER_RE` validation and restricted forwarded-host origin acceptance to configured `APP_URL` host matches. |
| Unsafe External Link Schemes in UI | `src/lib/security.ts`, `MultiTurnChatPanel.tsx`, `EvidenceTrustPanel.tsx`, `ProductUniverseTabs.tsx`, `RecallRadarScope.tsx`, `LandingPage.tsx`, `DashboardPage.tsx`, `RecallRadarPage.tsx`, `NoticeDetailsPage.tsx`, `CyberPassportPage.tsx`, `TrustScanPage.tsx`, `RegulatoryCommandPage.tsx`, `AdminCommandPage.tsx` | 86–97 | Dynamic source and official portal URLs rendered directly into `<a href=...>` anchors without a client-side protocol allowlist. | Medium | Fixed | Added `safeExternalHref()` permitting only `http:` and `https:` URLs and applied it across all dynamic external source and verification links in the UI. |
| Proposal Decision Replay | `src/server/store.ts`, `server.ts` | 2805–2845 | Re-submitting `/api/nexus/proposals/:id/decide` could re-apply an already approved or rejected governance proposal. | Medium | Fixed | Added `PROPOSAL_ALREADY_DECIDED` guard in `decideNexusProposal()` returning HTTP `409 Conflict` on replay attempts. |
| Local Store File Permissions & Atomicity | `src/server/store.ts` | 290–330 | `saveToDisk()` wrote directly to the target JSON file with default umask permissions, risking partial writes and overly broad file access. | Low | Fixed | Switched to temp-file write + atomic rename with `0o700` directory mode and `0o600` file mode. |
| Missing Security Headers, Rate Limits & Kill-Switch | `server.ts`, `.env.example` | 290–440, 662–665 | API mutations lacked a dedicated general mutation limiter, responses lacked `Cross-Origin-Opener-Policy` / production HSTS, and demo login had no explicit environment disable switch. | Low | Fixed | Added `apiMutationRateLimiter` (`180/min`), `aiRateLimiter` on analytics/nexus AI routes, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, HTTPS production HSTS, structured Zod schemas replacing `z.any()` in `/api/analytics/query`, `redirect: 'manual'` on webhook fetches, and `ALLOW_DEMO_MODE === 'false'` disable switch on `/api/auth/demo-session`. |
| Live WebSocket Auth & Origin Guard | `src/server/liveWs.ts`, `src/server/auth.ts`, `server.ts`, `src/components/ai/LiveVoiceAudioPanel.tsx` | 1–105, 161–215 | `/ws/live` upgraded WebSocket connections without checking user authentication, origin allowlists, or frame/query bounds. | High | Fixed | Extracted `parseActorFromToken()` to authenticate HTTP upgrade cookies/Bearer/Firebase tokens (`401`), enforced strict `Origin` allowlists (`403`), bounded frame sizes (`2 MB`), and validated mode/voice/language query parameters. |
| Extended AI Media Validation | `server.ts` | 394–448, 2755–2975 | Extended Gemini endpoints accepted arbitrary MIME strings or unverified base64 bytes. | Medium | Fixed | Applied `validateUploadedMedia()` magic-byte checks, strict image/audio MIME allowlists, and blocked active-script document types (`image/svg+xml`, HTML, JS). |
| Cross-Origin Access & CSRF | `server.ts` | 306–446 | Any `*.run.app` origin received credentialed CORS headers, and cookie-authenticated API mutations did not reject foreign `Origin` headers. | Medium | Fixed | Restricted CORS to configured `APP_URL`, localhost, and verified request hosts; added cross-origin cookie mutation rejection (`403`). |
| Reverse-Proxy Rate Limiting & Token Cap | `server.ts`, `src/server/auth.ts` | 290–401, 20–105 | Express did not trust the upstream proxy, rate-limit entries were not pruned, and revoked token IDs lacked a max-size bound. | Medium | Fixed | Enabled `app.set('trust proxy', 1)`, added periodic stale-key pruning in rate limiters, and capped `revokedTokens` at `10,000` entries with expiry pruning. |
| Image URL Validation | `src/lib/security.ts`, `server.ts`, `src/components/ProductImageFrame.tsx`, `src/pages/ProductFormPage.tsx` | 99–106 | Product `imageUrl` accepted arbitrary URL schemes before rendering in `<img>`. | Medium | Fixed | Added `isValidImageUrl()` allowing only empty strings, safe relative asset paths, or public `http(s)` URLs across form, server Zod schema, and UI frame. |
| Malformed JSON & Error Handling | `server.ts` | 1580–1602 | Invalid JSON bodies fell through to Express's default HTML error handler, and AI 502 responses echoed raw SDK error strings. | Medium | Fixed | Added a global JSON error middleware (`400` JSON on parse errors, `413` on oversized payloads, `500` generic fallback) and sanitized AI error responses. |
| Repository & Build Hygiene | `.gitignore`, `vite.config.ts` | 1–16, 1–40 | Keyfiles (`*.pem`, `*.key`) and local data files lacked explicit git ignore rules, and `vite.config.ts` relied on CommonJS `__dirname`. | Low | Fixed | Expanded `.gitignore` patterns while keeping `.env.example` tracked and switched `vite.config.ts` to `import.meta.dirname`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `src/server/gemini.ts`, `.env.example` | `GEMINI_API_KEY` is read exclusively from server `process.env` and never bundled into Vite client code (`dist/`). |
| Passwords & Sessions | `src/server/auth.ts` | Passwords use random 16-byte salts with `scrypt`; API session tokens are HMAC-SHA256 signed with `timingSafeEqual`, validated on `uid`/`email`/`jti`/`exp`, and stored in `HttpOnly; SameSite=None; Secure; Partitioned` cookies over HTTPS. |
| Ownership & RBAC | `server.ts`, `src/lib/security.ts`, `firestore.rules` | Every protected resource enforces `ownerId === actor.uid` (or explicit `reviewer`/`admin` checks) on both Express routes and Firestore rules (`email_verified == true`, field `hasOnly`, timestamp bounds). |
| Public Passport Privacy | `src/lib/lifecycle.ts`, `server.ts` | Public QR passports strip private `serialNumber`, `seller`, `purchasePrice`, and owner notes before publishing and immediately return `404` when revoked. |
| Standalone Offline UI | `public/tracenest.html` | User-supplied values rendered via template literals pass through `esc()` HTML entity escaping, keeping local-only `localStorage` views script-safe. |
| Audit Logging | `firestore.rules`, `src/server/store.ts` | `/auditLogs` is append-only (`allow update, delete: if false`) for verified reviewers and admins. |

### Dependency Audit Note
Running `bun audit` reported two transitive advisories in `@grpc/grpc-js` (`<1.13.6`, nested inside `firebase` and `firebase-admin`). The application uses `firebase` (`13.4.0`) and `firebase-admin` (`14.5.1`) and does not expose any gRPC server endpoint.

---

## PoC Verification

### 1. SSRF Protection for Internal IPv6, CGNAT & Intranet Hosts

#### Summary
| Field | Value |
|---|---|
| Issue Type | Server-Side Request Forgery Bypass Vectors & Permissive Evidence URL Regex |
| Impact | High |
| Affected File | `src/lib/security.ts:9–84`, `src/server/evidenceRoutes.ts:74,129` |
| Test Scenario | `POST /api/evidence` with `sourceUrl: "http://[::1]:8080/internal"`, `"http://100.64.0.10/secret"`, `"http://[::ffff:127.0.0.1]/admin"`, and `"http://metadata.internal/token"` |

#### How It Was Fixed
Extended `isValidHttpUrl()` to reject IPv4 `0.0.0.0/8` and CGNAT `100.64.0.0/10`, IPv6 loopback/link-local/ULA/IPv4-mapped ranges, URLs carrying `username:password`, `.local`/`.internal`/`.localhost`/`.localdomain` suffixes, and single-label intranet hostnames, then replaced raw `/^https?:\/\//i` regex validation in `src/server/evidenceRoutes.ts` with `isValidHttpUrl()`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Authenticated `POST /api/evidence` submits an internal or CGNAT `sourceUrl` | Payload passes shape check in `src/server/evidenceRoutes.ts:63` |
| 2 | Route calls `isValidHttpUrl(parsed.data.sourceUrl)` at `src/server/evidenceRoutes.ts:74` | `isPrivateOrReservedIpv4`, `isPrivateOrReservedIpv6`, or suffix check returns `false` |
| 3 | Final result | **Handled Safely (`400 Source URL must be a valid public http(s) URL.` returned; verified by `npm test`)** |

#### Conclusion
**Fix Verified** — Private IPv4/IPv6, CGNAT, credentialed, and internal DNS targets are blocked at validation before saving or outward reference.

---

### 2. Archive Exhaustion & Spoofed Office Document Signatures

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unbounded ZIP Decompression & Missing OpenXML Magic-Byte Verification |
| Impact | Medium |
| Affected File | `src/server/docParser.ts:10–55`, `server.ts:380–455` |
| Test Scenario | `parseDocumentBuffer()` given a 252-entry ZIP or >2 MB XML entry; `POST /api/ai/analyze-document` given `mimeType: "text/html"` or a `.docx` payload starting with plain ASCII instead of `PK\x03\x04` |

#### How It Was Fixed
Added strict archive bounds (`MAX_ZIP_ENTRIES = 250`, `MAX_ENTRY_DECOMPRESSED_BYTES = 2 MB`, `MAX_TOTAL_DECOMPRESSED_BYTES = 8 MB`) inside `loadBoundedZip()` and `readSafeZipText()`, guarded numeric XML entity decoding via `safeFromCodePoint()`, and enforced `ALLOWED_DOCUMENT_MIMES` plus ZIP header signature checks in `server.ts`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Upload enters `/api/ai/analyze-document` or `parseDocumentBuffer()` | `ALLOWED_DOCUMENT_MIMES` and magic-byte guard inspect decoded buffer bytes |
| 2 | Valid ZIP containers enter `loadBoundedZip()` and `readSafeZipText()` | Entry count (`>250`) or extracted byte budget (`>2 MB` / `>8 MB`) throws immediately |
| 3 | Final result | **Handled Safely (`400` rejected cleanly on spoofed/HTML uploads; oversized ZIP archives rejected without memory exhaustion; verified by `npm test`)** |

#### Conclusion
**Fix Verified** — Active-script uploads, spoofed Office containers, and decompression bombs are blocked before document parsing completes.

---

### 3. Registration Role Isolation, Governance Replay & Host Header Hardening

#### Summary
| Field | Value |
|---|---|
| Issue Type | Local Privilege Escalation Risk, Proposal Double-Decision & Forged Host Header CORS |
| Impact | High |
| Affected File | `src/server/auth.ts:185–216`, `src/server/store.ts:518–541`, `server.ts:305–360,2805–2845` |
| Test Scenario | `POST /api/auth/register` with `role: "admin"`, replay `POST /api/nexus/proposals/:id/decide`, and `GET /api/health` with `Origin: https://evil-attacker.example` + `X-Forwarded-Host: evil-attacker.example` |

#### How It Was Fixed
Removed unverified local-token bootstrap elevation from `parseActorFromToken()`, restricted Firebase bootstrap promotion to `email_verified === true`, prevented duplicate proposal decisions via `PROPOSAL_ALREADY_DECIDED` (`409`), and added `SAFE_HOST_HEADER_RE` + `APP_URL` host matching for `X-Forwarded-Host` in CORS and WebSocket origin builders.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unprivileged registration sends `role: "admin"`; approved proposal receives second decide `POST`; health check carries forged `X-Forwarded-Host` | Handlers enter registration, decision guard, and `getAllowedOrigins(req)` |
| 2 | `registerUser()` forces `role: "consumer"`; `decideNexusProposal()` sees non-pending state; `getAllowedOrigins()` drops unverified forwarded host | Escalation ignored, `PROPOSAL_ALREADY_DECIDED` thrown, forged origin excluded |
| 3 | Final result | **Handled Safely (`consumer` role enforced, `409 Conflict` on replay, zero reflected `Access-Control-Allow-Origin`; verified by `npm test`)** |

#### Conclusion
**Fix Verified** — Self-registration cannot claim admin roles, governance approvals cannot be replayed, and forged forwarding headers cannot bypass origin checks.
