# TRACENEST HORIZON Ω V30.0 — Architectural Audit & Implementation Plan

## 1. Execution Sequence (`PLANNER → DESIGNER → BUILDER → TESTER`)
1. **PLANNER (Complete)**: Full codebase audit across `/server.ts`, `/src/server/store.ts`, `/src/server/gemini.ts`, `/src/lib/*`, `/src/pages/*`, `/firestore.rules`, `/firebase-blueprint.json`, and `/public/tracenest.html` to extend existing modules without duplication.
2. **DESIGNER**: Enforce zero-pill metadata discipline, tabular monospace numerals (`font-mono tabular-nums`), asymmetric split console layouts for Physics/Simulation & 3D Spatial Canvas (Three.js + `RoomEnvironment` + software-WebGL guard + accessible 2D SVG/table fallback), and explicit non-certification/status disclosures.
3. **BUILDER**:
   - Pure deterministic domain engine `/src/lib/horizon.ts` + unit tests `/src/lib/horizon.test.ts` (`node:test`).
   - Backend `/api/horizon/*` routes in `/server.ts`, persistence in `/src/server/store.ts`, and grounded Gemini 15-Agent Orchestrator (`gemini-4-hydrogen` with function-calling / structured JSON, prompt-injection defense, cost/latency/tool observability) in `/src/server/gemini.ts`.
   - Extend `/engineering` (`EngineeringWorkbenchPage.tsx`) with MBSE Interfaces, Configuration Baselines, Architectural Decision Records (ADRs), Release Gate Verifier, and SysML v2 / OSLC JSON-LD export.
   - Extend `/intelligence` (`IntelligencePage.tsx`) with the 15-Agent Council (`GENESIS`, `COGNITION`, `ORACLE`, `EVIDENCE`, `ENGINEER`, `QUALITY`, `MATERIAL`, `BATTERY`, `CYBER`, `SUPPLY`, `REGULATORY`, `REPAIR`, `VISION`, `SIMULATOR`, `GUARDIAN`), restricted tool registry, prompt-injection guardrails, and observability log viewer.
   - Create unified `/horizon` (`HorizonObservatoryPage.tsx`) integrating: 3D Spatial Component & Digital Thread Universe (Three.js WebGL + 2D fallback), Physics & Thermal/Degradation Theatre, Product Forensics Lab, Visual Autonomous Workflow Builder with mandatory Human Approval Gates, Robotics/Edge Capability & Authorization Matrix, Data Ontology/Entity Resolution & Horizon V30 Status Matrix.
   - Upgrade `/public/tracenest.html` backward-compatibly to **V30.0** (`schemaVersion: 30`, preserving `tracenest_v10_workspace`) within the strict Single-File Offline Boundary (15 built-in diagnostics).
4. **TESTER**: `npm test` (`horizon.test.ts` + existing suites), co-executed `compile_applet` + `lint_applet`, `npm run build`, `restart_dev_server`, and real headless Chromium verification via `playwright-cli` on desktop & mobile viewports with 0 console/runtime errors.

---

## 2. Architectural Audit & Non-Duplication Mapping
- **No Duplication of Requirements / BOM / ECO**: `EngineeringWorkbenchPage.tsx` + `/src/lib/titan.ts` already implement Requirements Traceability, Multi-Level BOM hierarchies, ECO Impact Analysis, and 2D SVG Digital Thread. Horizon V30 extends `/engineering` with a dedicated **MBSE, Baselines & Release Gates** tab and SysML v2 / OSLC JSON-LD exports.
- **No Duplication of AI Assistant**: `IntelligencePage.tsx` + `/src/server/gemini.ts` already handle grounded Q&A, Notice Explainer, Label Extractor, and Invoice Extractor. Horizon V30 upgrades `/intelligence` with a **15-Agent Orchestrator & Observability** tab backed by `POST /api/horizon/agents/run` and `GET /api/horizon/agents/logs`.
- **Database Infrastructure**: `molten-gradient-rbvhw` Cloud SQL quota (`DEVELOPER_EDITION_QUOTA_PER_PROJECT_EXHAUSTED`) remains active; cloud persistence stays cleanly on **Cloud Firestore** + Express persistent store (`TracenestStore`) + browser `localStorage` for `/public/tracenest.html`.

---

## 3. Technology & Standards Evaluations (Requested by Horizon Ω V30.0)
1. **SysML v2 & OSLC Interoperability**:
   - Implemented deterministic text **SysML v2** (`package`, `part def`, `requirement def`, `connection`) and **OSLC JSON-LD** (`oslc_rm:Requirement`, `oslc_cm:ChangeRequest`, `dcterms:identifier`) exporters directly from Vault Products, BOM nodes, Requirements, and MBSE Interfaces. Live external OSLC REST bidirectional sync servers remain `INTEGRATION READY` (requires enterprise PLM endpoint credentials).
2. **ROS 2 / MQTT / OPC UA / ONNX Runtime Device Gateway**:
   - Explicitly modeled as an architecture capability & security matrix (`INTEGRATION READY` / `FUTURE ROADMAP`). Every device command or firmware push requires explicit operator authorization, signed role verification, and safety-interlock confirmation; never simulates live hardware actuation as connected.
3. **Three.js WebGL vs OpenUSD / WebGPU Spatial Engine**:
   - Interactive 3D Component Twin & Digital Thread Universe implemented with **Three.js WebGL2** (`RoomEnvironment` IBL, PBR materials, exploded-view slider, raycast inspection, and automatic software-WebGL coalesced rendering guard plus 2D SVG/table accessibility fallback). OpenUSD/glTF external OEM CAD streaming remains `FUTURE ROADMAP`.
4. **GraphRAG & Multi-Agent Gemini Orchestration**:
   - Uses `@google/genai` server-side (`gemini-4-hydrogen`) with strict `<untrusted_data>` isolation, deterministic prompt-injection screening (`detectPromptInjection`), per-agent tool allowlists, token/latency observability logging, and human review gates before modifying safety-critical records.

---

## 4. Horizon Ω V30.0 — 6-Tier Capability Status Matrix

| # | Horizon Domain | Status | Honest Operational Scope |
|---|---|---|---|
| 01 | Universal Digital Product Passport & Vault | `FULLY IMPLEMENTED` | Vault, Public QR Share, CycloneDX/SPDX Cyber Passport, offline V30 schema validator. |
| 02 | Deterministic Recall Matching & TrustScan | `FULLY IMPLEMENTED` | Leading-zero preserving batch/lot/serial/range rules; brand-only blocked. |
| 03 | Modular 15-Agent AI Orchestrator & Observability | `FULLY IMPLEMENTED` | Real server-side Gemini runs across 15 scoped agents with tool allowlists, injection checks, and latency/token logs (requires `GEMINI_API_KEY`). |
| 04 | Systems Engineering, MBSE, Baselines & Release Gates | `FULLY IMPLEMENTED` | Requirements, Multi-Level BOM, ECO Impact, Interfaces, ADRs, Release Gate checks, SysML v2 & OSLC JSON-LD export. |
| 05 | Product Forensics & Authenticity Intelligence | `FULLY IMPLEMENTED` | GTIN-13 check-digit validation, cross-product serial/batch collision detection, provenance & revision audit. |
| 06 | Physics & Thermal / Degradation Simulation Theatre | `SIMULATED` | Educational/engineering estimation models (Li-ion RC thermal rise, Arrhenius cycle fade, enclosure convection, TCO) with explicit non-certification disclosure. |
| 07 | Visual Autonomous Workflow Builder & Replay | `LOCALLY IMPLEMENTED` / `FULLY IMPLEMENTED` | DAG step editor, version snapshots, deterministic execution replay, and mandatory Human Approval Gate for consequential actions. |
| 08 | 3D Spatial Component & Digital Thread Universe | `FULLY IMPLEMENTED` | Real Three.js WebGL interactive exploded hardware twin & node graph with software-GL guard and accessible 2D SVG/table fallback. |
| 09 | Data Intelligence, Ontology & Entity Resolution | `LOCALLY IMPLEMENTED` | Deterministic identifier normalization, canonical entity clustering, lineage summary, and field completeness telemetry. |
| 10 | Google Workspace Chat Safety Bridge | `INTEGRATION READY` | OAuth popup + in-memory token + confirmation modals at `/chat`; requires Business/Enterprise Workspace Chat App setup. |
| 11 | External Regulator Live Feed Ingestion | `SIMULATED` | Curated seed + manual/AI draft ingestion + verification queue; live external regulator polling adapters pending. |
| 12 | Robotics / ROS 2 / MQTT / OPC UA / ONNX Gateways | `INTEGRATION READY` | Architecture, schema contract, and safety-interlock authorization design ready; requires physical edge broker endpoints. |
| 13 | W3C Verifiable Credentials & External DID Ledger | `FUTURE ROADMAP` | Requires cryptographic issuer KMS/HSM keys and external revocation registries. |
| 14 | Cloud SQL Relational Cluster | `BLOCKED` | Blocked by `DEVELOPER_EDITION_QUOTA_PER_PROJECT_EXHAUSTED` on `molten-gradient-rbvhw`; superseded by Cloud Firestore. |
