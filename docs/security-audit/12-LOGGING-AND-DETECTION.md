# Phase 11 — Security Logging & Detection (`@12-log-analysis`)

**Target**: StreamCore  
**Branch**: `main` | **Commit**: `451c5227125df4fc990b64ce13f8c6d644cf67cc`

*Note: Live production logs were unavailable; this is a logging coverage and detection engineering review.*

---

## 1. Logging Coverage Review

- **Next.js App**: No structured JSON security logger; only ad-hoc `console.error` on unhandled failures. No audit events emitted for login success/failure, OTP throttling, or `/api/admin/*` mutations.
- **Nginx**: Default access/error logging assumed; `nginx/streamcore.conf` does not define a custom JSON log format with `$request_time`, `$upstream_status`, or `$http_range`.
- **PostgreSQL**: No `log_connections`, `log_disconnections`, or `pgaudit` configured in `docker-compose.prod.yml`.

---

## 2. Proposed Detection Rules

| Threat Scenario | Log Source | Required Fields | Detection Condition & Threshold | Severity | False-Positive Considerations | Recommended Response |
|---|---|---|---|---|---|---|
| **OTP Abuse / SMS Cost** | Next.js / Nginx | `client_ip`, `path`, `status`, `mobile_hash` | `POST /api/auth/request` >= 10/min per IP or `429` spike >= 20/5m | High | Corporate NAT / shared office Wi-Fi | Block IP at Nginx/WAF; verify `SMS_DAILY_BUDGET` |
| **Auth Brute Force** | Next.js / Nginx | `client_ip`, `path`, `status` | `POST /api/auth/verify` `400`/`429` >= 15/5m | High | Typo-prone users | Temporary IP rate-limit; alert SOC |
| **Account Enumeration** | Next.js / Nginx | `client_ip`, `path`, `status` | `POST /api/auth/verify` `403` >= 5/5m | Medium | Suspended employee retrying login | Unify error response (`SC-IAM-001`) |
| **Unauthorized Video / Scraping** | Nginx / Next.js | `user_id`, `client_ip`, `path`, `status`, `http_range` | `GET /api/play/*` `401`/`404` >= 10/5m OR `200`/`206` across >20 distinct `itemId`s/10m | High | Browser preloading multiple lessons | Revoke session; inspect `user_id` |
| **Excessive HTTP Range** | Nginx | `client_ip`, `path`, `http_range`, `status` | `GET /api/play/*` with `Range` >= 120 req/min per IP | Medium | Aggressive seeking in player | Enforce Nginx `limit_req` |
| **Admin Privilege / Mutations** | Next.js Audit | `actor_id`, `action`, `target_id`, `status` | Any `POST`/`PATCH`/`DELETE` to `/api/admin/*` or `404` from non-admin | High | Legitimate admin bulk import | Alert on non-admin `404` probing; log all admin changes |
| **DB Auth Failures** | PostgreSQL | `user`, `database`, `error_severity` | `FATAL: password authentication failed` >= 3/5m | Critical | Misconfigured migration script | Isolate `db` network; rotate `POSTGRES_PASSWORD` |

---

## 3. Findings (Phase 11)

### `SC-LOG-001` — Absence of Structured Security & Admin Audit Logging (P1 / High)
- **CWE**: CWE-778 (Insufficient Logging) | **CVSS v4.0**: `CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:N/VI:N/VA:N/SC:N/SI:N/SA:N` (0.0 — Informational/Hardening, elevated to P1 operational priority)
- **Location**: `src/app/api/**`, `nginx/streamcore.conf`, `docker-compose.prod.yml`
- **Remediation**: Implement structured JSON logging (pino/winston) for auth, playback, and admin events, and ship Nginx/PostgreSQL logs to a central SIEM.
