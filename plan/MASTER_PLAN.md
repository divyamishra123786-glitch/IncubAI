# IncubAI — Master Phase-Wise Execution Plan

> **Location:** `plan/MASTER_PLAN.md`  
> **Execution Engine:** GSD `/executor` (atomic per-task commits, deviation rules, `SUMMARY.md`)  
> **UI Craft:** `/unslop` (9-pass design system & visual polish)  
> **Code Review:** Structured static & security review gate (note: `ponytail` skill is not installed locally in `.agents/skills`; manual/agent review checklist applied)

---

## Architecture Alignment (Existing IncubAI + Reference Spec)

| Layer | Current IncubAI Stack (Verified) | Reference Spec Additions to Integrate |
|---|---|---|
| **Database** | MongoDB + Mongoose (10 models: `User`, `Cohort`, `Startup`, `Evaluation`, `KpiReport`, `HistoricalRecord`, `ModelVersion`, `AllocationPlan`, `AuditLog`, `MentorInvite`) | Additive models/fields: `StartupDocument` (upload metadata + magic-byte check), `FundingOpportunity`, `FundingApplication`, `EvaluationComment` |
| **Backend** | Node.js + Express (CommonJS), `bcryptjs` (12), httpOnly JWT + `tokenVersion`, CSRF (`X-Requested-With: incubai`), Zod `.strict()`, pure JS ML/Forecast/Optimization engines | Document upload/download routes (5 MB, PDF/PNG/JPEG, magic-byte validation, private storage), Funding Opportunities & Applications API, stateless Financial Calculator endpoint (`POST /api/financials/calculate`), Review Comments |
| **Frontend** | React 18 + Vite + CSS variables (Growth Rings Design System), 13 inline SVG charts, lazy routes | Opportunity & Application views, Document upload/download panel, Financial Break-Even Calculator page, `/unslop` 9-pass polish |
| **Testing** | 121 backend tests (`node:test` + `supertest` + `mongodb-memory-server`), 55 frontend tests (`vitest` + RTL) | Add integration & unit tests for Documents, Opportunities, Applications, Calculator, and new UI screens |

---

## Phase Overview

| Phase | Plan File | Scope | Verification Gate |
|---|---|---|---|
| **Phase 1** | [PHASE_01_DATABASE_BACKEND.md](PHASE_01_DATABASE_BACKEND.md) | Database schemas, document upload security, funding opportunities/applications, financial calculator, review comments | `npm test` ($\ge 140$ passing) |
| **Phase 2** | [PHASE_02_FRONTEND_UNSLOP.md](PHASE_02_FRONTEND_UNSLOP.md) | New React pages + `/unslop` 9-pass UI craft across all screens | `npm run test:client` ($\ge 65$ passing) + `npm run build` |
| **Phase 3** | [PHASE_03_REVIEW_VERIFICATION.md](PHASE_03_REVIEW_VERIFICATION.md) | Code review (security, concurrency, N+1, edge cases), docs sync, live Atlas/Render check | Zero high/critical issues, clean `git status` |
