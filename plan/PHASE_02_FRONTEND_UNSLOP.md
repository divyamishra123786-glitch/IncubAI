---
phase: 2
plan: frontend-and-unslop
type: auto
autonomous: true
---

# Phase 2 — Frontend Pages & `/unslop` 9-Pass UI Polish

## Objective
Add React interfaces for Financial Calculator, Funding Opportunities/Recommendations, and Startup Documents, then run a complete `/unslop` 9-pass craft pass across all views.

## Tasks

### Task 2.1: New Frontend Pages & Components
- `client/src/pages/tools/FinancialCalculatorPage.jsx`: Interactive break-even, margin, and growth calculator wired to `POST /api/financials/calculate` with explicit edge-case messages (`Break-even not reachable`).
- `client/src/pages/opportunities/OpportunitiesPage.jsx`: Browse open opportunities, filter by sector/amount, apply with an approved startup, and view ranked recommendations.
- `client/src/components/DocumentPanel.jsx`: Upload PDF/PNG/JPEG (max 5 MB), list uploaded metadata, authorized download, and delete on drafts.

### Task 2.2: `/unslop` 9-Pass Audit & Execution
1. **Spacing:** 4px grid (`4, 8, 12, 16, 20, 24, 32`) across all new & existing panels.
2. **Color:** Neutral paper/ink surfaces (`#f5f2ea` / `#14110e`), single `forest` accent, hairline borders.
3. **Icons:** Consistent 16px `1.5`-stroke inline SVG icons; zero emoji labels.
4. **Copy:** Sentence-case labels, no exclamation marks in UI chrome, no hype words.
5. **Type:** `Literata` + `Public Sans` + `Geist Mono` (`tabular-nums`), weights 400/500/600.
6. **Layout:** Responsive 12-column grid, asymmetric chart/stat proportions, collapsible mobile nav.
7. **Details:** Nested radii (`12px` cards, `8px` controls), keycap `<kbd>` shortcuts.
8. **Visuals:** All 13+ inline SVG charts with empty states, keyboard focus tooltips, and screen-reader labels.
9. **Motion:** Crisp `150ms ease` transitions, no pulsing/glowing elements.

### Task 2.3: Frontend Tests & Build
- Expand `client/tests/frontend.test.jsx` to $\ge 65$ passing tests.
- Run `npm run build` and verify zero Vite warnings/errors.
