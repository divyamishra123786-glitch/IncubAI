# IncubAI REST API Reference

All API routes are mounted under `/api`. State-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) require:
- Header: `X-Requested-With: incubai`
- Header (when body is present): `Content-Type: application/json`
- Errors always return `{ "error": { "code": "...", "message": "..." } }`.

## System
- `GET /health` — Health check (`{ ok: true, service: "incubai-api", timestamp }`).

## Authentication
- `POST /api/auth/signup` — Register a Founder (or Admin if email is in `ADMIN_EMAILS`). Body: `{ name, email, password }`.
- `POST /api/auth/login` — Sign in and set httpOnly JWT cookie. Body: `{ email, password }`.
- `POST /api/auth/logout` — Clear session cookie.
- `GET /api/auth/me` — Current authenticated user profile.
- `POST /api/auth/change-password` — Change password and increment `tokenVersion`. Body: `{ currentPassword, newPassword }`.
- `POST /api/auth/logout-all` — Increment `tokenVersion` and clear cookie.
- `DELETE /api/me` — Delete account (requires `{ password }`; cascades founder startup data; blocked for admins owning cohorts).

## Mentor Invites (Admin) & Mentor Signup
- `POST /api/admin/mentor-invites` — Generate single-use 7-day mentor invite code (`{ email? }`).
- `GET /api/admin/mentor-invites` — List mentor invites (without raw/hashed codes).
- `POST /api/auth/signup-mentor` — Register mentor with `{ name, email, password, inviteCode, skills?, capacityStartups? }`.

## Cohorts
- `GET /api/cohorts` — List cohorts (founders see `open`/`running`; admins see all).
- `POST /api/cohorts` — Create cohort (Admin, max 20 cohorts).
- `GET /api/cohorts/:id` — Get cohort details.
- `PATCH /api/cohorts/:id` — Update cohort (Admin).
- `PATCH /api/cohorts/:id/budget` — Update cohort budget (Admin).
- `DELETE /api/cohorts/:id` — Delete empty cohort (Admin).
- `GET /api/cohorts/:id/overview` — Funnel, stage/sector mix, resource usage (Admin).

## Startups
- `POST /api/startups` — Create draft application (Founder, max 300 startups; rejects protected attributes).
- `PATCH /api/startups/:id` — Update own draft (Founder).
- `POST /api/startups/:id/submit` — Validate completeness and submit (Founder).
- `GET /api/startups` — Role-scoped list with `cohortId`, `sector`, `stage`, `status`, `search`, `sort`, `page`, `limit`.
- `GET /api/startups/:id` — Role-scoped details (404 if unauthorized; founders never see evaluations/scores).
- `POST /api/startups/:id/reviewers` — Assign mentor reviewers `{ reviewerIds }` (Admin).
- `POST /api/startups/:id/decision` — Record human decision `{ outcome: "accept"|"waitlist"|"reject", reason }` (Admin, audit logged).

## Evaluations
- `PUT /api/startups/:id/evaluations` — Upsert 1–5 rubric scores `{ scores: { team, product, market, traction, financial, impact }, comment? }` (Assigned Mentor).
- `GET /api/startups/:id/evaluations` — List evaluations and aggregate disagreement indicator (Admin or Assigned Mentor; 403 for Founder).

## KPIs, Forecast & Health
- `POST /api/startups/:id/kpis` — Submit monthly KPI (`YYYY-MM`, not in future, unique per month, Founder).
- `GET /api/startups/:id/kpis` — List startup KPIs (Owner, Assigned Mentor, or Admin).
- `PATCH /api/startups/:id/kpis/:kpiId` — Edit KPI within 7 days of creation (Founder).
- `GET /api/startups/:id/forecast` — 5,000-path Monte Carlo runway forecast (requires $\ge 3$ KPI months).
- `GET /api/startups/:id/health` — 0–100 health score & early-warning flags (founders receive health without `modelProbability`).
- `POST /api/startups/:id/narrative` — Generate executive narrative (`template` or optional `gemini`, 10/hr limit, Admin/Mentor).

## Predictive Models & Historical Data (Admin)
- `GET /api/models` — List all trained model versions.
- `GET /api/models/active` — Get currently active model.
- `POST /api/models/train` — Train new model `{ seed?, lambda?, source: "synthetic"|"imported" }` (does not auto-activate).
- `POST /api/models/:id/activate` — Activate model `{ reason }` (audit logged).
- `GET /api/models/:id/calibration` — Get 10-bin calibration table, Brier score, and log loss.
- `POST /api/historical/import` — Import historical CSV up to 1 MB / 5,000 total rows.
- `GET /api/startups/:id/prediction` — Success probability + log-odds explanations (Admin or Assigned Mentor).

## Resource Allocation & Reports (Admin)
- `POST /api/cohorts/:id/plans` — Run Knapsack + Min-Cost Flow + Water-Filling scenario and save as `draft`.
- `GET /api/cohorts/:id/plans` — List cohort allocation plans.
- `GET /api/plans/:id` — Get allocation plan details.
- `POST /api/plans/compare?a=&b=` — Compute deltas between two plans.
- `POST /api/plans/:id/approve` — Approve plan `{ reason }` (supersedes previous approved plan, immutable, audit logged).
- `GET /api/plans/:id/export?format=csv|json` — Export plan (formula-injection-safe CSV).
- `GET /api/cohorts/:id/report?format=csv|json` — Portfolio report with data source disclaimer.
- `GET /api/audit` — Paginated, filterable append-only audit log.
