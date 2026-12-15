# Phase 1 — Architecture & Threat Modeling (`@38-threat-model-review`)

**Target**: StreamCore  
**Branch**: `main` | **Commit**: `451c5227125df4fc990b64ce13f8c6d644cf67cc`  
**Audit Date**: 2026-12-16

---

## 1. Verified System Architecture

Inspection of the actual codebase confirms the following architecture (correcting initial assumptions where they differ from implementation):

- **Web Framework**: Next.js 16.2.3 (`output: "standalone"` in `next.config.ts`) using a **hybrid App Router + Pages Router** model:
  - App Router (`src/app/api/**`) handles authentication, catalog, favorites, presence, play progress, brand assets, and all admin APIs.
  - Pages Router (`src/pages/api/play/[itemId].ts`, `src/pages/api/plays/index.ts`) handles MP4 playback streaming and play session creation (`api.bodyParser: false, responseLimit: false`).
- **Private MP4 Delivery**: **Does NOT use signed URLs**. Instead, `GET /api/play/[itemId]` authenticates the session cookie, checks entitlement via `loadPlaybackItem()`, and in production returns `200 OK` with `X-Accel-Redirect: /_private_media/<encoded-relative-path>` (`src/pages/api/play/[itemId].ts:33-36`). Nginx (`nginx/streamcore.conf:5-21`) serves the file from `/srv/streamcore/media/` using `internal;`, `sendfile on;`, and `disable_symlinks on;`.
- **Authentication**: Passwordless **SMS OTP** via Kavenegar (`src/modules/auth/sms.ts`) or `fake` provider in non-production (`src/lib/config.ts:20-26`), issuing HMAC-SHA256 signed session tokens (`SESSION_SECRET`) stored in an `HttpOnly` cookie (`streamcore_session`).
- **Database**: PostgreSQL 17 (`postgres:17-alpine`) accessed via Drizzle ORM (`drizzle-orm` + `pg` pool, `DB_POOL_MAX`).
- **Background Workers**: **No separate background worker daemon or job queue exists** in the repository. Learning reports, Excel exports, media scanning (`fs` + `ffprobe`), and presence heartbeats run synchronously inside Next.js API route handlers.
- **Deployment**: Docker Compose (`docker-compose.prod.yml`) with `db` + 2 `app` replicas behind host/container Nginx (`nginx/streamcore.conf`).

---

## 2. Data Flow Diagram

```mermaid
flowchart LR
    U["Employee / Admin Browser"] -->|"HTTPS / HTTP :80/:443"| N["Nginx Reverse Proxy"]
    N -->|"proxy_pass :3000/:3001"| A["Next.js App (2 replicas)"]
    A -->|"SQL (pg pool)"| DB[("PostgreSQL 17")]
    A -->|"HTTPS API"| K["Kavenegar SMS API"]
    A -->|"X-Accel-Redirect: /_private_media/..."| N
    N -->|"sendfile() read-only"| M[("Media Storage /srv/streamcore/media")]
    A -->|"read/write"| B[("Brand Assets /srv/streamcore/assets")]
    A -->|"execFile(ffprobe)"| M
```

---

## 3. Critical Assets & Trust Boundaries

| Boundary | Principal Crossing | Required Security Property | Enforcing Component | Gap / Risk |
|---|---|---|---|---|
| **TB-1: Internet/LAN → Nginx** | Unauthenticated / Authenticated Users | TLS termination, rate limiting, security headers, body size limits | Nginx (`nginx/streamcore.conf`) | No TLS, no rate limiting, no security headers in `streamcore.conf` |
| **TB-2: Nginx → Next.js App** | Proxied HTTP requests | Trusted `X-Forwarded-For` / `Host`, internal-only `/_private_media/` | Nginx + `src/modules/auth/csrf.ts` | `X-Forwarded-For` trusted without `set_real_ip_from`; `x-streamcore-proxy: nginx` header spoofable if app port exposed |
| **TB-3: Next.js → PostgreSQL** | App service (`nextjs` user) | Least-privilege DB role, parameterized queries, TLS | Drizzle ORM + `src/db/index.ts` | App connects as `postgres` superuser/owner (`POSTGRES_USER`); no `sslmode` |
| **TB-4: Next.js → Kavenegar** | App service | API key confidentiality, SMS budget/rate control | `src/modules/auth/sms.ts` | Kavenegar API key in `.env`; SMS cost abuse if OTP throttling bypassed |
| **TB-5: Next.js → Media / Assets FS** | Admin / Viewer requests | Path traversal prevention, safe `ffprobe` execution | `xaccel.ts`, `scanner.ts`, `assets/route.ts` | `BRAND_ASSETS_ROOT` mounted RW; `ffprobe` runs on untrusted filenames |

---

## 4. STRIDE Threat Model

| Category | Threat | Affected Component | Likelihood | Impact | Existing Control |
|---|---|---|---|---|---|
| **Spoofing** | Brute-force or replay of 6-digit SMS OTP; account enumeration via `/api/auth/request` | `src/app/api/auth/request`, `verify` | Medium | High | HMAC-SHA256 OTP hash, attempt limits, IP/mobile throttling (verified in Phase 3) |
| **Tampering** | CSRF on state-changing routes; Excel Formula Injection in `/api/admin/reports.xlsx` | `csrf.ts`, `reports/export.ts` | Medium | Medium | Origin/Referer check in `csrf.ts`; `export.ts` needs formula neutralization check |
| **Repudiation** | Lack of immutable audit log for admin actions (user disable, grant changes, asset upload) | Admin APIs, Nginx | High | Medium | No dedicated `audit_logs` table in `src/db/schema.ts` |
| **Information Disclosure** | Unauthorized access/download/enumeration of private MP4s; PII exposure in reports | `/api/play/[itemId]`, `/_private_media/` | Medium | High | Session + `loadPlaybackItem()` + Nginx `internal;` |
| **Denial of Service** | 1,000-user MP4 range-request saturation; `ffprobe` / `scan` blocking Node event loop; SMS budget exhaustion | `nginx`, `scanner.ts`, `sms.ts` | High | High | `sendfile on`, `DB_POOL_MAX`, `SMS_DAILY_BUDGET` |
| **Elevation of Privilege** | Disabled employee retaining valid session; horizontal IDOR on `/api/plays/[id]/progress` | `session.ts`, `plays/[id]/progress` | Medium | High | Verified in Phase 3 |

---

## 5. Private MP4 Access, Sharing, Download & Enumeration Evaluation

1. **Direct Access**: `/_private_media/` is marked `internal;` in `nginx/streamcore.conf:6`, blocking direct external requests.
2. **URL Sharing**: Because delivery uses cookie-authenticated `GET /api/play/[itemId]` + `X-Accel-Redirect` (not signed URLs), sharing the `/api/play/<uuid>` URL with an unauthenticated or unauthorized user fails with `401`/`404`.
3. **Downloading**: Any **authorized** user can download the raw MP4 by replaying `GET /api/play/[itemId]` with their own session cookie (inherent to progressive MP4 delivery without DRM).
4. **Enumeration**: `itemId` is a UUIDv4 (`^[0-9a-f]{8}-...`), preventing sequential integer enumeration.
