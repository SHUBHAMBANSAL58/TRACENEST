# TRACENEST V20 — Known Limitations & Capability Boundaries

This document explicitly separates **real persistent platform workflows** from **procedural visualizations** and **external integration dependencies** so operators never misinterpret illustrative or environment-gated outputs.

---

## 1. Procedural 3D Models vs CAD / Physical Telemetry
- **Spatial Digital Twin & Reactor Visuals (`HeroIntelligenceCore3D`, `SpatialDigitalTwinCanvas`, `HolographicPassportStage`)**: Render procedural Three.js geometry (subsystem cores, thermal shells, BOM assemblies) driven by registered product metadata and status. They represent **illustrative architectural models**, not certified mechanical STEP/IGES CAD assemblies or real-time hardware oscilloscope feeds unless an external IoT connector supplies measurements.
- **Disassembly & Thermal Simulation**: Visualizes structural BOM layers and deterministic stress models without claiming laboratory destructive testing.

## 2. External Service Dependencies (User/Project Environment Controlled)
- **Gemini AI Routes (`/api/ai/*`, `/intelligence`)**: Require `GEMINI_API_KEY` configured in runtime environment secrets. When absent or unavailable, deterministic grounded synthesis and local retrieval fallbacks remain operational and clearly labeled.
- **Google Maps Geospatial Hub (`/maps`)**: Requires `VITE_GOOGLE_MAPS_API_KEY` for live interactive Google Maps tiles; shows deterministic coordinate fallback state when unconfigured.
- **Google Chat Safety Bridge (`/chat`)**: Requires user-consented Google OAuth 2.0 client scopes (`https://www.googleapis.com/auth/chat.*`). No simulated message dispatches are performed without live OAuth authorization.
- **SMS / Email Alert Dispatch**: Requires optional `TWILIO_*` or `RESEND_API_KEY` / `SMTP_*` environment variables in `server.ts`. Settings page inspects live server integration readiness without fabricating active delivery gateways.

## 3. Browser Hardware & WebGL Constraints
- **Software WebGL / Headless Environments**: When Chromium runs on SwiftShader (`isSoftwareGl === true`), TRACENEST automatically switches to the **Performance** visual budget (`targetFps: 0` background loop, `afterDraw()` 3D pacing, reduced particle/DPR caps) to preserve crisp responsiveness and prevent GPU process stalls.
- **Camera QR/Barcode Scanner**: Requires browser HTTPS / localhost permissions and physical or emulated camera stream access (`navigator.mediaDevices.getUserMedia`).

## 4. Regulatory & Safety Authority Disclaimer
- TRACENEST is an independent product safety, lifecycle, and engineering evidence record platform—**not** a government certification body (e.g., BIS, CPSC, EU Safety Gate). Official notices carry verifiable source URLs and human review logs.

## 5. Production Deployment & Dependency Notes
- **Preview vs. Locked-Down Production Auth**: Set `ALLOW_DEMO_MODE=false` and a persistent `SESSION_SECRET` in production deployments so demo workspace login is disabled and HMAC session cookies survive server restarts.
- **Transitive Dependency Advisories**: `bun audit` flags two upstream `@grpc/grpc-js` (`<1.13.6`) advisories nested under `firebase` and `firebase-admin`. TRACENEST does not run a gRPC server; resolving the warning requires upstream dependency updates from Firebase SDKs.
