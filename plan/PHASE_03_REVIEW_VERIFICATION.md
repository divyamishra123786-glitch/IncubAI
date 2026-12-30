---
phase: 3
plan: code-review-and-verification
type: auto
autonomous: true
---

# Phase 3 — Code Review, GSD Verification & Deployment Sync

## Objective
Perform a thorough code review across all backend, frontend, and database layers, verify every test and build gate, and update documentation.

## Code Review Checklist
- **Security:**
  - `passwordHash` has `select: false` and is never returned.
  - CSRF `X-Requested-With: incubai` enforced on all state-changing routes.
  - Zod `.strict()` rejects unexpected fields and non-string NoSQL operator objects.
  - Uploaded files checked for magic bytes, stored outside web root, and cleaned up on DB failure.
  - `404` returned instead of `403` when hiding unauthorized startups/documents.
- **Database & Concurrency:**
  - Unique compound indexes enforced (`KpiReport`, `Evaluation`, `FundingApplication`).
  - Optimistic concurrency checks on status transitions (`409 Conflict` on race).
- **Frontend & Accessibility:**
  - Founders never see internal model probabilities or mentor identities/scores.
  - All charts have `role="img"`, `aria-label`, and empty states.
- **GSD `/executor` Protocol:**
  - Atomic commits per task.
  - Update `.gsd/STATE.md` and `plan/SUMMARY.md` with exact observed test counts and commit hashes.
