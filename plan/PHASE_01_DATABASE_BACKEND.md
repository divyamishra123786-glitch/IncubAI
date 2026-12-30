---
phase: 1
plan: database-and-backend
type: auto
autonomous: true
---

# Phase 1 — Database & Backend Extensions

## Objective
Extend the existing MongoDB + Express backend additively with Document Management, Funding Opportunities & Applications, Evaluation Comments, and the Stateless Financial Calculator while preserving all 121 existing tests.

## Tasks

### Task 1.1: Database Models (MongoDB / Mongoose — Additive Only)
- `server/src/models/StartupDocument.js`: `startupId` (ref Startup), `uploadedById` (ref User), `originalName`, `storedName` (unique random hex + ext), `mimeType` (`application/pdf`, `image/png`, `image/jpeg`), `sizeBytes` (max 5 MB).
- `server/src/models/FundingOpportunity.js`: `createdById` (ref User), `title`, `description`, `sector` (optional/null = any), `minStageRank` (1–4 matching `idea`, `prototype`, `mvp`, `revenue`), `maxStageRank` (1–4), `minAmountINR`, `maxAmountINR`, `minScore` (0–100 health/eval threshold), `opensAt`, `deadline`, `status` (`draft`, `open`, `closed`).
- `server/src/models/FundingApplication.js`: `opportunityId`, `startupId` (unique compound index `{ opportunityId, startupId }`), `amountRequestedINR`, `coverNote`, `status` (`submitted`, `under-review`, `accepted`, `declined`, `withdrawn`).
- `server/src/models/EvaluationComment.js`: `evaluationId`, `authorId`, `authorRole`, `body` (max 2000 chars).

### Task 1.2: Stateless Financial Calculator Engine & Route
- `server/src/engines/financials.js` (pure function, no I/O):
  - Inputs: `price`, `units`, `fixedCost`, `variableCost`, `previousRevenue`.
  - Outputs: `revenue`, `expenses`, `profit`, `marginPct` (`null` if revenue = 0), `growthPct` (`null` if previousRevenue $\le 0$), `breakEvenUnits` (`0` if `F=0, P>V`; `null` if `P <= V` and `F > 0`; `Math.ceil(F / (P - V))`), `breakEvenRevenue`, `marginOfSafetyPct`.
- `POST /api/financials/calculate` (authenticated, Zod-validated).

### Task 1.3: Document Upload & Authorized Download (No Multer, Preserves CSRF)
- Private upload directory outside static web root (`server/uploads/`, gitignored).
- Validate ownership/draft status **before** writing, decode base64 payload, enforce 5 MB max, verify leading magic bytes (`%PDF-`, PNG `\x89PNG\r\n\x1a\n`, JPEG `\xFF\xD8\xFF`), store under random hex filename, delete file on DB failure.
- `POST /api/startups/:id/documents`, `GET /api/startups/:id/documents`, `GET /api/documents/:id/download` (`Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`), `DELETE /api/documents/:id`.

### Task 1.4: Funding Opportunities & Rule-Based Recommendations
- `POST /api/opportunities` (admin), `GET /api/opportunities` (authenticated; drafts admin-only), `PATCH /api/opportunities/:id` (admin; lock eligibility fields after first application).
- `GET /api/startups/:id/recommendations` (owner or admin; requires `status === 'accepted'` or `'graduated'`; deterministic rule-based filter + `35C + 25S + 25A + 15D` ranking).
- `POST /api/opportunities/:id/applications` (founder owner of accepted startup), `GET /api/applications` (founder sees own, admin sees all), `PATCH /api/applications/:id/status` (admin), `POST /api/applications/:id/withdraw` (founder owner).
- `POST /api/evaluations/:id/comments` & `GET /api/evaluations/:id/comments` (assigned mentor, admin, or founder after decision with mentor identity hidden).

### Task 1.5: Backend Tests
- Add `server/tests/opportunities_documents_financials.test.js` covering magic-byte rejection, 5 MB limit, duplicate application `409`, deadline `422`, calculator edge cases (`P <= V`, `prevRev = 0`), and RBAC `404` rules.
