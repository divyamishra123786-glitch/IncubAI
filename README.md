# IncubAI

**AI-Based Business Incubation System for Predictive Analytics and Strategic Resource Allocation**

> *"Predictive Intelligence. Smarter Incubation. Better Startup Outcomes."*

IncubAI is a full-stack, security-hardened startup incubation platform. It combines pure-JavaScript machine learning, stochastic financial forecasting, weighted health scoring, and exact mathematical optimization to support incubator administrators, mentors, and founders — while keeping every acceptance, rejection, and allocation approval under human authority with a written reason.

## Key Capabilities
- **Predictive Analytics (Pure JS):** L2-regularized Logistic Regression trained from scratch with stratified 80/20 split, ROC AUC (exact rank-based), Brier score, 10-bin calibration, and log-odds feature explanations.
- **Financial Runway Forecasting:** 5,000-path seeded Monte Carlo simulation over 24 months producing P10/P50/P90 runway and survival probabilities.
- **Health & Early Warnings:** 0–100 weighted health score with confidence tracking and early-warning flags (`LOW_RUNWAY`, `REVENUE_DECLINE`, `LOW_MILESTONES`, `STALE_MENTORING`).
- **Strategic Resource Allocation:** Multiple-Choice Knapsack DP (funding), Min-Cost Max-Flow SPFA (mentor matching), and Weighted Max-Min Fair Water-Filling (seats, lab hours, cloud credits) compared dynamically against Equal Split and Greedy baselines.
- **Growth Rings UI:** React 18 + Vite frontend with inline SVG charts, Growth Rings startup identity glyphs, light/dark themes, and role-based dashboards.
- **Documents, Funding Opportunities & Calculator:** Magic-byte verified PDF/PNG/JPEG document uploads (`server/uploads/`), rule-based funding opportunity recommendations (`35C + 25S + 25A + 15D`) & applications, evaluation comments, and a stateless financial unit-economics calculator.
- **Security & Governance:** `bcryptjs` cost 12, httpOnly `SameSite=Lax` JWT cookies with `tokenVersion`, custom-header CSRF, strict Zod validation, rate limiting, append-only `AuditLog`, and strict exclusion of protected attributes.

## Architecture
```
+------------------------+         +---------------------------------------+
|  React 18 + Vite SPA   |  /api   |  Express.js REST API (CommonJS)       |
|  (Growth Rings UI)     +-------->+  Auth / CSRF / Zod / RBAC / RateLimit |
+------------------------+         +-------------------+-------------------+
                                                       |
                     +---------------------------------+---------------------------------+
                     |                                 |                                 |
                     v                                 v                                 v
        +------------+-----------+        +------------+-----------+        +------------+-----------+
        | Pure Analytics Engines |        | Pure Allocation Engines|        | MongoDB + Mongoose     |
        | features, synthetic,   |        | knapsack, mincostflow, |        | Users, Cohorts,        |
        | logistic, forecast,    |        | waterfill, planner     |        | Startups, KPIs, Evals, |
        | health, narrative      |        |                        |        | Models, Plans, Audit   |
        +------------------------+        +------------------------+        +------------------------+
```

## Quick Start

### 1. Configure Environment
```bash
cp .env.example .env
# Edit .env and set MONGODB_URI and a 32+ char JWT_SECRET
```

### 2. Install Dependencies
```bash
npm install
npm --prefix client install
```

### 3. Seed Demo Data (Development Only)
```bash
npm run seed
```
Demo accounts created by `npm run seed`:
- **Admin:** `admin@incubai.local` / `AdminPass123!`
- **Mentors:** `mentor1@incubai.local` .. `mentor3@incubai.local` / `MentorPass123!`
- **Founders:** `founder1@incubai.local` .. `founder14@incubai.local` / `FounderPass123!`

### 4. Run Development Servers
```bash
npm run dev          # Backend on http://localhost:4000
npm run dev:client   # Frontend on http://localhost:5173 (proxies /api to :4000)
```

### 5. Run Tests & Production Build
```bash
npm test             # 129 backend tests (node:test + supertest + mongodb-memory-server)
npm run test:client  # 58 frontend tests (Vitest + React Testing Library)
npm run build        # Builds client/dist served automatically by Express in production
npm start            # Runs production server
```

## Documentation
- [API Reference](docs/API.md)
- [Methodology & Formulas](docs/METHODOLOGY.md)
- [Synthetic Data & CSV Import](docs/DATA.md)
- [Security & Threat Model](docs/SECURITY.md)
- [Viva Voce Q&A](docs/VIVA.md)

## License
MIT — see [LICENSE](LICENSE).
