# IncubAI — Phase-Wise Master Plan & Verification Tracker

> **Purpose:** Single source of truth for building, auditing, polishing (`/unslop`), and verifying the complete IncubAI platform against the Master Prompt. Every completed task is compared against this plan before moving forward.

---

## Current Baseline Audit (Compared Against Master Prompt)

| Area | Master Prompt Requirement | Current Status | Gap / Next Action |
|---|---|---|---|
| **Backend Core & Security** | Express (CommonJS), Helmet, `bcryptjs` cost 12, 7d httpOnly `SameSite=Lax` JWT + `tokenVersion`, CSRF `X-Requested-With: incubai`, Zod `.strict()`, rate limits, central error handler | **DONE** | Verified by 121 backend tests |
| **MongoDB Models (10)** | `User`, `Cohort`, `Startup`, `Evaluation`, `KpiReport`, `HistoricalRecord`, `ModelVersion`, `AllocationPlan`, `AuditLog` (append-only), `MentorInvite` | **DONE** | Verified by integration tests & live Atlas connection |
| **Pure ML & Forecast Engines** | `features.js`, `synthetic.js` (800 seeded), `logistic.js` (L2, stratified 80/20, early stopping), `metrics.js` (AUC w/ ties, Brier, calibration), `explain.js`, `forecast.js` (5,000-path Monte Carlo), `health.js`, `narrative.js` | **DONE** | Verified by deterministic unit tests |
| **Pure Optimization Engines** | `knapsack.js` (MCKP DP), `mincostflow.js` (SPFA), `waterfill.js` (Largest Remainder), `planner.js` (Equal & Greedy baselines + compare) | **DONE** | Verified against brute force (200 Knapsack + 100 Flow) |
| **REST API & Seed** | All `/api/*` endpoints, `/health`, `npm run seed` (14 startups, 8-mo KPIs, 800 synthetic, active model, draft plan) | **DONE** | Verified end-to-end |
| **Frontend Core & Routing** | React 18 + Vite, lazy routes, `AuthContext`, `ThemeContext`, `ToastContext`, `RoleGuard`, `GrowthRings`, `DataSourceBadge`, `Modal`, `Navbar` | **DONE** | 52 Vitest tests passing |
| **Frontend Functional Completeness** | Reviewer assignment UI, KPI 7-day edit UI, Cohort edit/budget UI, all 13 SVG charts (including KPI performance, Stage distribution, Resource utilization) | **PARTIAL** | Add missing UI controls & remaining 3 SVG charts in Phase 2 |
| **`/unslop` UI/UX Craft Pass** | 4px spacing grid, quiet chrome, 1 primary + 1 secondary hero CTA, sentence-case labels (no uppercase `th` tracking), mobile nav menu, aligned `tabular-nums`, refined Growth Rings & chart hierarchy | **PENDING** | Execute in Phase 3 following `/unslop` 9-pass order |
| **Docs, CI & Deployment** | `README.md`, `API.md`, `METHODOLOGY.md`, `DATA.md`, `SECURITY.md`, `VIVA.md`, `ci.yml`, `LICENSE`, Render build + Atlas SRV DNS fix | **DONE** | Re-verify after Phase 2 & 3 |

---

## Phase-Wise Execution Plan (GSD)

### Phase 1 — Plan & Baseline Verification
- [x] Inspect codebase and test suites (`121` backend tests, `52` frontend tests).
- [x] Create `docs/PHASE_PLAN.md` in the repository and commit.
- [x] Verify live MongoDB Atlas + Render deployment environment configuration (`DB_CONNECTED`, `HEALTH: 200`).

### Phase 2 — Functional Completeness & Missing 13 SVG Charts
Compare against Master Prompt Sections 11 & 13:
1. [x] **Admin Cohort Management (`AdminCohortsPage.jsx`):** Added Edit Cohort & Budget modal (`PATCH /api/cohorts/:id` + `PATCH /api/cohorts/:id/budget`) and Stage Distribution chart (`stageMix`).
2. [x] **Admin Startup Detail (`AdminStartupDetailPage.jsx`):** Added `GET /api/admin/mentors`, Assign Mentor Reviewers panel (`POST /api/startups/:id/reviewers`), and Health Score Breakdown chart.
3. [x] **Founder My Startup (`FounderStartupPage.jsx`):** Added KPI Performance (Milestones %) chart and 7-day Edit KPI modal (`PATCH /api/startups/:id/kpis/:kpiId`).
4. [x] **Admin Allocation Planner (`AdminAllocationPage.jsx`):** Added Resource Utilization (%) SVG chart.
5. [x] **Tests:** Added Vitest coverage for all Phase 2 workflows and charts.

### Phase 3 — `/unslop` UI/UX Craft Pass (9 Ordered Passes)
- [x] **Direction:** Editorial, grounded, analytical; Growth Rings mark as signature.
- [x] **Spacing, Color, Copy, Type, Layout, Details & Motion:** Enforced 4px grid (`24px` container, `20px` cards, `16px` gaps), quiet hairline borders (`rgba(..., 0.1)`), sentence-case table headers, dark-mode high-contrast primary button, mobile nav menu toggle (`<= 768px`), asymmetric hero split with 1 primary + 1 secondary link, keycap `<kbd>` styling, and `150ms ease` transitions.

### Phase 4 — Final Verification & Production Readiness
- [x] Run `npm test` (121 passing, 0 failing).
- [x] Run `npm run test:client` (55 passing, 0 failing).
- [x] Run `npm run build` cleanly.
