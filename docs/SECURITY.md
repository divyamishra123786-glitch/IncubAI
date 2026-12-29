# IncubAI Security Architecture & Threat Model

## 1. Authentication & Session Security
- **Password Hashing:** `bcryptjs` with cost factor `12`. `passwordHash` has `select: false` in Mongoose and is never logged or returned.
- **Constant-Time Login:** Unknown emails execute a dummy `bcrypt.compare` against a precomputed cost-12 hash and return the same generic error (`"Invalid email or password"`).
- **Cookies & JWT:** 7-day JWT stored in `httpOnly`, `SameSite=Lax` cookies (`Secure: true` in production). Never stored in `localStorage`.
- **Session Revocation:** `tokenVersion` is embedded in the JWT and verified against the database on every authenticated request. Password changes and `POST /api/auth/logout-all` increment `tokenVersion`.
- **Startup Guard:** The server refuses to start if `MONGODB_URI` is missing or `JWT_SECRET` is `< 32` characters.

## 2. CSRF & Request Hardening
- Every `POST`, `PUT`, `PATCH`, and `DELETE` request requires `X-Requested-With: incubai`, and requests with bodies require `Content-Type: application/json`, otherwise `403 CSRF_FAILED`.
- `helmet()` security headers, `100kb` default JSON body limit (`1mb` dedicated to `/api/historical/import`), `TRUST_PROXY` from environment.

## 3. Input Validation & Injection Defense
- Strict `zod` `.strict()` schemas on every `body`, `query`, and `params`.
- Rejects objects where strings are expected (preventing MongoDB `$ne`/`$gt` NoSQL operator injection).
- Strips ASCII control characters from free text and escapes RegExp metacharacters (`escapeRegex`) before `$regex` searches.

## 4. Authorization & Privacy
- **Role Assignment:** Public signup always creates `founder` (or `admin` only when the email is in `ADMIN_EMAILS`). Mentors can only register via single-use, 7-day, SHA-256-hashed `MentorInvite` codes.
- **404 Visibility Rule:** Callers who may not view a startup (other founders, unassigned mentors) receive `404 Not Found` rather than `403` to avoid leaking resource existence.
- **Founder Model-Score Privacy:** Founders never see internal model probabilities or mentor evaluations.
- **Append-Only Audit Log:** `AuditLog` blocks all Mongoose `update*` and `delete*` hooks and static methods.

## 5. Rate Limiting & Resource Caps
- Auth endpoints: 10 requests / 15 min / IP.
- Authenticated write endpoints: 120 requests / min / user.
- AI narrative summaries: 10 requests / hour / user.
- Incubator caps: 20 cohorts, 300 startups, 2,000 KPI reports, 5,000 historical records.

## 6. Honest Security Limits
- Relies on MongoDB network isolation and TLS in production (MongoDB Atlas).
- Without Redis, `express-rate-limit` uses in-memory stores per Node process.
