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

### Phase 1 — Plan & Baseline Verification (Current)
- [x] Inspect codebase and test suites (`121` backend tests, `52` frontend tests).
- [x] Create `docs/PHASE_PLAN.md` in the repository and commit.
- [ ] Verify live MongoDB Atlas + Render deployment environment variables.

### Phase 2 — Functional Completeness & Missing 13 SVG Charts
Compare against Master Prompt Sections 11 & 13:
1. **Admin Cohort Management (`AdminCohortsPage.jsx`):**
   - Add **Edit Cohort** and **Edit Budget** modal using `PATCH /api/cohorts/:id` and `PATCH /api/cohorts/:id/budget`.
   - Add **Startup Stage Distribution** chart (`stageMix`) alongside Application Funnel & Sector Distribution.
2. **Admin Startup Detail (`AdminStartupDetailPage.jsx`):**
   - Add **Assign Mentor Reviewers** panel (`POST /api/startups/:id/reviewers`) so admins can assign mentors directly from the UI.
   - Display **Health Breakdown** bars (Model 40, Runway 20, KPI Trend 15, Milestones 15, Mentor 10) explicitly.
3. **Founder My Startup (`FounderStartupPage.jsx`):**
   - Add **KPI Performance** chart (milestone completion % & burn vs revenue) and **Edit KPI** modal within the 7-day window (`PATCH /api/startups/:id/kpis/:kpiId`).
   - Display **Approved Resources** summary when an approved cohort plan includes the startup.
4. **Admin Allocation Planner (`AdminAllocationPage.jsx`):**
   - Add **Resource Utilization** SVG chart (used vs available vs reserve for funding, seats, lab hours, cloud credits).
5. **Tests:** Add Vitest assertions for every new UI workflow and chart.

### Phase 3 — `/unslop` UI/UX Craft Pass (9 Ordered Passes)
Apply `unslop/SKILL.md` strictly in order:
- **Direction:**
  - *Product:* Evidence-based startup incubation platform for cohort managers, mentors, and founders.
  - *Character:* Editorial, grounded, analytical.
  - *World:* Field journal & financial ledger — warm paper (`#f5f2ea`), ink (`#1d1a16`), forest (`#1f5d46`), river (`#3a78b5`), terracotta (`#c2512d`).
  - *Moments:* Concentric Growth Rings identity glyph and the Monte Carlo / Allocation charts.
  - *Signature:* Concentric Growth Rings mark used consistently on brand, queue rows, and startup headers.
- **Pass 1 (Spacing):** Enforce 4px grid (`4, 8, 12, 16, 20, 24, 32`), consistent card padding (`20px`), aligned table columns.
- **Pass 2 (Color):** Quiet hairline borders (`6–10%` ink opacity), neutral app surfaces, single primary accent (`forest`), dark-mode primary button off-white with dark ink where appropriate.
- **Pass 3 (Icons):** Consistent 16px/18px `1.5` stroke inline SVG icons; zero emoji labels.
- **Pass 4 (Copy):** Sentence-case everywhere, no exclamation marks in UI chrome, short labels (`Search`, not `Search anything...`), concise hero copy.
- **Pass 5 (Type):** `Literata` + `Public Sans` + `Geist Mono` (`tabular-nums`), sentence-case table headers (remove `text-transform: uppercase`), weights 400/500/600 only.
- **Pass 6 (Layout):** Asymmetric hero split on `LandingPage.jsx` (1 primary + 1 secondary CTA), responsive mobile nav menu toggle for `< 768px`, asymmetric dashboard grid rhythm (wide primary chart + compact stat cards/list).
- **Pass 7 (Details):** Nested radii (`12px` cards, `8px` controls), keycap styling for `?` / `/` / `Esc`, muted chart gridlines.
- **Pass 8 & 9 (Visuals & Motion):** Clean SVG chart legends, tooltips, and subtle transitions (`150ms ease`).

### Phase 4 — Final Verification & Production Readiness
- [ ] Run `npm test` (target: $\ge 121$ passing, 0 failing).
- [ ] Run `npm run test:client` (target: $\ge 55$ passing, 0 failing).
- [ ] Run `npm run build` and verify production Express server serves `client/dist` + `/health`.
- [ ] Re-verify every item in Section 21 Final Quality Checklist and update `docs/PHASE_PLAN.md` checkboxes.
