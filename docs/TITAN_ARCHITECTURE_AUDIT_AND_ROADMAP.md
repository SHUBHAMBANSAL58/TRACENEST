# TRACENEST TITAN ∞ — Architecture Audit & Prioritized Implementation Roadmap

**Date:** 2026-12-05  
**Scope:** Audit of TRACENEST Releases 1–3 (`Vault`, `Warranty OS`, `Recall Radar`, `TrustScan`, `Cyber Passport Studio`, `Regulatory Command`) against TRACENEST TITAN ∞ Systems 1–10 and Singularity ∞ portable offline intelligence capabilities.

---

## 1. Existing Module Audit & Non-Duplication Strategy

| TITAN ∞ System | Existing TRACENEST Coverage | Gap to Address Incrementally | Strategy (Extend, Never Duplicate) |
| :--- | :--- | :--- | :--- |
| **System 1 — Engineering Intelligence** | `Product` (`modelNumber`, `batchNumber`), `RegulatoryDocument` | Multi-level BOM hierarchy, structured `ProductRequirement` records, Engineering Change Orders (`EngineeringChangeOrder`), revision/release gates | Add `/engineering` Workbench anchored directly to `Product.id`, `RegulatoryDocument.id`, and `CyberPassport.id`. |
| **System 2 — Manufacturing Intelligence** | `batchNumber`, `lotNumber`, `serialNumber` on `Product`; `PURCHASE`/`REGISTRATION` in `ProductLifecycleEvent` | Production orders, factory equipment, batch/unit genealogy & component consumption | Deferred to **Priority 2**; schema foreign keys (`bomNodeId`, `batchNumber`) prepared in Priority 1. |
| **System 3 — Quality Engineering** | `RecallActionRecord`, `OfficialSource` verification queue | FMEA, Non-conformance, CAPA/8D, calibration & test coverage links | Deferred to **Priority 3**; `ProductRequirement.testEvidenceRef` prepares test traceability links cleanly. |
| **System 4 — Product Software Intelligence** | **Already Implemented (Release 3)**: `CyberPassport` (`/cyber`), CycloneDX & SPDX JSON SBOM parser, firmware update history, EoS evaluator, advisories, reviewer verification | Link software components to physical hardware BOM subassemblies & Digital Thread traversal | Link `BomNode.cyberComponentId` directly to `CyberPassport.components[]` without duplicating SBOM UI. |
| **System 5 — Digital Thread Intelligence** | 2D SVG Knowledge Graph (`/insights`: `product ↔ brand ↔ manufacturer ↔ notice ↔ authority`) | Full `Requirement → BOM Assembly → Component → Cyber SBOM → Regulation → Product → Recall` lineage & ECO impact traversal | Implement deterministic `computeDigitalThreadImpact` & `buildDigitalThreadGraph` in `src/lib/titan.ts`. |
| **System 6 — Industrial AI Council** | Server-side `@google/genai` (`gemini-4-hydrogen`) for Notice Explanation, Product/Invoice/Notice Extraction, Safety Q&A, Regulatory Draft Applicability | AI-assisted requirement & BOM draft extraction grounded in engineering specs | Add `/api/ai/engineering-extract` with strict `ai_extracted_pending_review` provenance & human approval gate. |
| **System 7 — Visual Engineering Workspace** | Interactive SVG Knowledge Graph (`/insights`), LCS clause diff (`/regulatory`) | Interactive BOM hierarchy tree, Digital Thread lineage canvas, Global Command Palette (`Ctrl/Cmd + K`) | Build accessible SVG Digital Thread Canvas + hierarchical BOM tree + `CommandPalette.tsx` using pure React/SVG (zero WebGL overhead). |
| **System 8 — Product Commerce** | `PublicProductPassport` QR sharing (`/passport/:shareId`), purchase value tracking | Resale/refurbishment/trade-in economics & portable offline dossier export | Add **Self-Contained Offline HTML Passport Dossier** export (`generateSelfContainedHtmlDossier`) in Priority 1; commerce workflows in Priority 6. |
| **System 9 — Data Interoperability** | JSON/CSV export patterns, CycloneDX/SPDX JSON ingestion | PLM/ERP/MES/QMS versioned connector contracts | Prepare clean REST schemas & JSON export/import contracts; defer external ERP connectors to Priority 6. |
| **System 10 — Engineering Governance** | Eight-Pillar `firestore.rules`, `AuditLogEntry`, RBAC (`consumer`/`reviewer`/`admin`), `node:test` + `api.test.ts` | Extend rules, blueprint, audit logs, and automated unit + API tests to all new Engineering entities | Enforce strict owner IDOR protection, Eight-Pillar validation, and `reviewer`/`admin` ECO approval gates. |

---

## 2. Prioritized Incremental Implementation Roadmap

1. **TITAN Phase 1 (Current Build — Priority 1 + ECO Impact + Portable HTML Dossier)**:
   - **Data Models & Pure Logic (`src/types/tracenest.ts`, `src/lib/titan.ts`)**: `ProductRequirement`, `BomNode` (multi-level parent-child tree + Cyber SBOM linkage), `EngineeringChangeOrder` (ECO), deterministic `computeDigitalThreadImpact` traversal, `buildDigitalThreadGraph`, and `generateSelfContainedHtmlDossier` (XSS-safe, 100% offline single-file HTML export).
   - **Security & Persistence**: `firebase-blueprint.json`, Eight-Pillar `firestore.rules` (ESLint-verified & deployed), server store persistence + audit logging, Zod-validated `/api/engineering/*` endpoints, and server-side `/api/ai/engineering-extract` (`gemini-4-hydrogen`).
   - **Frontend Experience**: `/engineering` (Engineering & Digital Thread Workbench), Global Command Palette (`Ctrl/Cmd + K`), and single-file Offline HTML Dossier export inside `/vault/:id`.
2. **TITAN Phase 2 (Priority 2 — Manufacturing Genealogy & Batch Traceability)**: Production work orders, factory lot consumption linking physical batches to `BomNode` revisions, and batch-to-recall blast radius calculation.
3. **TITAN Phase 3 (Priority 3 — Quality Engineering, FMEA & CAPA/8D)**: Failure Mode & Effects Analysis matrix, non-conformance tracking, calibration logs, and `ProductRequirement` test coverage sign-off.
4. **TITAN Phase 4 (Priority 5 — Multi-View Spatial Inspection)**: Optional 3D STEP/glTF assembly viewer (`Three.js` with software-WebGL fallback) paired with BOM node selection.
5. **TITAN Phase 5 (Priority 6 — Product Commerce & Enterprise Connectors)**: Refurbishment/trade-in ledger and signed PLM/ERP webhook sync contracts.
