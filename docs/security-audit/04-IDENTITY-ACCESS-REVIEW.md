# Phase 3 — Identity & Access Management (`@28-identity-access-review`)

**Target**: StreamCore  
**Branch**: `main` | **Commit**: `451c5227125df4fc990b64ce13f8c6d644cf67cc`

---

## 1. Authentication, OTP & Session Controls

| Control | Implementation | Status | Evidence |
|---|---|---|---|
| **OTP Generation** | `crypto.randomInt(100000, 1000000)` (6 digits, CSPRNG) | **PASS** | `src/modules/auth/otp.ts:14-16` |
| **OTP Storage** | HMAC-SHA256(`OTP_HMAC_SECRET`, `${mobileE164}:${code}`) | **PASS** | `src/modules/auth/otp.ts:18-24` |
| **OTP Comparison** | `crypto.timingSafeEqual` on hex buffers | **PASS** | `src/modules/auth/otp.ts:26-31` |
| **OTP Expiration & Single-Use** | 120s TTL; `consumedAt` set on verification | **PASS** | `src/modules/auth/otp.ts:8` |
| **OTP Throttling & Cost Control** | 60s resend delay, 5/hr/mobile, 20/hr/IP, `SMS_DAILY_BUDGET` (1000/day) | **PARTIAL** | `src/modules/auth/otp.ts:8-12,69-100` (IP limit bypassable via `SC-WEB-002` `X-Forwarded-For` spoofing) |
| **Session Creation & Storage** | 32-byte `crypto.randomBytes`, SHA-256 hashed in `sessions` table, 14-day TTL | **PASS** | `src/modules/auth/session.ts:13-28` |
| **Session Cookie Flags** | `httpOnly: true`, `sameSite: "lax"`, `secure: NODE_ENV === "production"`, `path: "/"` | **PASS** | `src/modules/auth/session.ts:33-39` |
| **Disabled Employee Access** | `getSessionUserFromToken()` joins `users` and requires `eq(users.active, true)` | **PASS** | `src/modules/auth/session.ts:73` |
| **Account Enumeration** | `/api/auth/verify` returns `403 Account is suspended` distinct from `400 Invalid or expired code` | **FINDING (P3)** | `src/app/api/auth/verify/route.ts:38-44` |

---

## 2. Complete Authorization Matrix (All 26 API Endpoints)

| Endpoint | Method | Authentication | Required Role | Ownership Check | Authorization Status | Evidence |
|---|---|---|---|---|---|---|
| `/api/auth/request` | `POST` | Public | None | N/A | **PASS** (CSRF + rate limit) | `src/app/api/auth/request/route.ts` |
| `/api/auth/verify` | `POST` | Public | None | N/A | **PASS** (CSRF + OTP) | `src/app/api/auth/verify/route.ts` |
| `/api/auth/logout` | `POST` | Session (optional) | Any | Self session | **PASS** (CSRF) | `src/app/api/auth/logout/route.ts` |
| `/api/auth/me` | `GET` | `requireAuth()` | `employee` / `admin` | Self | **PASS** | `src/app/api/auth/me/route.ts` |
| `/api/auth/profile` | `PATCH` | `requireAuth()` | `employee` / `admin` | Self (`auth.user.id`) | **PASS** (CSRF) | `src/app/api/auth/profile/route.ts` |
| `/api/catalog` | `GET` | `requireAuth()` | `employee` / `admin` | `canAccessTitle()` | **PASS** | `src/app/api/catalog/route.ts` |
| `/api/titles/[slug]` | `GET` | `requireAuth()` | `employee` / `admin` | `canAccessTitle()` | **PASS** | `src/app/api/titles/[slug]/route.ts` |
| `/api/favorites/[titleId]` | `POST`/`DELETE` | `requireAuth()` | `employee` / `admin` | `auth.user.id` + `canAccessTitle()` | **PASS** (CSRF) | `src/app/api/favorites/[titleId]/route.ts` |
| `/api/presence` | `POST` | `requireAuth()` | `employee` / `admin` | `auth.user.id` | **PASS** (CSRF) | `src/app/api/presence/route.ts` |
| `/api/plays` | `POST` | `loadPlaybackItem()` | `employee` / `admin` | `canAccessTitle()` | **PASS** (CSRF) | `src/pages/api/plays/index.ts` |
| `/api/plays/[id]/progress` | `POST` | `requireAuth()` | `employee` / `admin` | `eq(plays.userId, auth.user.id)` | **PASS** (CSRF) | `src/app/api/plays/[id]/progress/route.ts:40` |
| `/api/play/[itemId]` | `GET`/`HEAD` | `loadPlaybackItem()` | `employee` / `admin` | `canAccessTitle()` | **PASS** | `src/pages/api/play/[itemId].ts:22-27` |
| `/api/assets/[key]` | `GET` | Conditional (`!isSiteLogo`) | `employee` / `admin` | `canAccessTitle()` | **PASS** | `src/app/api/assets/[key]/route.ts:32-47` |
| `/api/admin/assets` | `POST` | `requireAdmin()` | `admin` | N/A | **PASS** (CSRF) | `src/app/api/admin/assets/route.ts:14-17` |
| `/api/admin/categories` | `GET`/`POST`/`PATCH`/`DELETE` | `requireAdmin()` | `admin` | N/A | **PASS** (CSRF on mutations) | `src/app/api/admin/categories/route.ts` |
| `/api/admin/grants` | `GET`/`POST`/`DELETE` | `requireAdmin()` | `admin` | N/A | **PASS** (CSRF on mutations) | `src/app/api/admin/grants/route.ts` |
| `/api/admin/import` | `POST` | `requireAdmin()` | `admin` | N/A | **PASS** (CSRF) | `src/app/api/admin/import/route.ts` |
| `/api/admin/items` | `GET`/`POST`/`PATCH`/`DELETE` | `requireAdmin()` | `admin` | N/A | **PASS** (CSRF on mutations) | `src/app/api/admin/items/route.ts` |
| `/api/admin/reports` | `GET` | `requireAdmin()` | `admin` | N/A | **PASS** | `src/app/api/admin/reports/route.ts` |
| `/api/admin/reports.xlsx` | `GET` | `requireAdmin()` | `admin` | N/A | **PASS** | `src/app/api/admin/reports.xlsx/route.ts` |
| `/api/admin/scan` | `POST` | `requireAdmin()` | `admin` | N/A | **PASS** (CSRF) | `src/app/api/admin/scan/route.ts` |
| `/api/admin/settings` | `GET`/`PATCH` | `requireAdmin()` | `admin` | N/A | **PASS** (CSRF on PATCH) | `src/app/api/admin/settings/route.ts` |
| `/api/admin/titles` | `GET`/`POST`/`PATCH`/`DELETE` | `requireAdmin()` | `admin` | N/A | **PASS** (CSRF on mutations) | `src/app/api/admin/titles/route.ts` |
| `/api/admin/users` | `GET`/`POST`/`PATCH` | `requireAdmin()` | `admin` | N/A | **PASS** (CSRF on mutations) | `src/app/api/admin/users/route.ts` |
| `/api/admin/users/import/preview` | `POST` | `requireAdmin()` | `admin` | N/A | **PASS** (CSRF) | `src/app/api/admin/users/import/preview/route.ts` |
| `/api/admin/users/import/commit` | `POST` | `requireAdmin()` | `admin` | N/A | **PASS** (CSRF) | `src/app/api/admin/users/import/commit/route.ts` |

---

## 3. Findings (Phase 3)

### `SC-IAM-001` — Suspended Account Enumeration in `/api/auth/verify` (P3 / Low)
- **CWE**: CWE-204 (Observable Response Discrepancy) | **CVSS v4.0**: `CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:L/VI:N/VA:N/SC:N/SI:N/SA:N` (2.7)
- **Location**: `src/app/api/auth/verify/route.ts:38-44`
- **Evidence**: Returns `403 { error: "Account is suspended" }` vs `400 { error: "Invalid or expired code" }`.
- **Remediation**: Return a generic `400` or `403` error without disclosing account suspension state, or block OTP issuance silently for suspended accounts.
