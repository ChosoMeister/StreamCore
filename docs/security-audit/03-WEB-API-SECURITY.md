# Phase 2 — Application & API Security (`@09-web-security`)

**Target**: StreamCore (Next.js 16.2.3 App Router + Pages Router)  
**Branch**: `main` | **Commit**: `451c5227125df4fc990b64ce13f8c6d644cf67cc`

---

## 1. OWASP Top 10 & API Security Summary

| Domain | Status | Key Observation & Evidence |
|---|---|---|
| **SQL Injection** | **PASS** | Drizzle ORM parameterized queries throughout; zero `sql.raw` usage in `src/`. |
| **XSS** | **PASS (with note)** | React auto-escaping; `OrchidCurves.tsx:72,102` uses `dangerouslySetInnerHTML` only on static SVG markup from `public/` (not user input). Missing CSP increases blast radius if XSS is ever introduced. |
| **CSRF** | **PASS** | State-changing routes call `requireCsrf(request)` (`src/lib/http.ts:40-45`) or `verifyCsrfOrigin()` (`src/modules/auth/csrf.ts:6-30`), enforcing `Origin` or `Referer` against `APP_ORIGIN`. |
| **SSRF** | **PASS** | No user-supplied URLs fetched server-side; `ffprobe` uses `-protocol_whitelist file` (`src/modules/import/ffprobe.ts:35-36`). |
| **IDOR / BOLA** | **PASS** | `POST /api/plays/[id]/progress` filters by `and(eq(plays.id, playId), eq(plays.userId, auth.user.id))` (`src/app/api/plays/[id]/progress/route.ts:40`). `GET /api/play/[itemId]` and `GET /api/assets/[key]` enforce `canAccessTitle()`. |
| **Path Traversal** | **PASS** | `buildXAccelRedirectPath()` (`src/modules/playback/xaccel.ts:5-24`) rejects `/`, `\`, control chars, `.`, and `..`. `GET /api/assets/[key]` restricts `key` to `/^[a-f0-9-]+\.(png\|jpg\|jpeg\|webp)$/i`. |
| **Command Injection** | **PASS** | `probeMp4File()` (`src/modules/import/ffprobe.ts:26-40`) uses `execFile("ffprobe", [...])` with array arguments (no shell interpolation). |
| **Excel Formula Injection** | **PASS** | `buildReportsWorkbook()` (`src/modules/reports/export.ts:7-12,33-34,42,54`) prefixes `=`, `+`, `-`, `@`, `\t`, `\r` with `'`. |
| **File Upload Validation** | **FINDING (P2)** | `POST /api/admin/assets` (`src/app/api/admin/assets/route.ts:24-27`) validates only client-supplied `file.type` MIME header, not magic bytes. |
| **Security Headers & CSP** | **FINDING (P1)** | No `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, or `Strict-Transport-Security` headers in `next.config.ts`, `src/`, or `nginx/streamcore.conf`. |
| **IP Spoofing / Rate Limit Bypass** | **FINDING (P1)** | `getClientIp()` (`src/lib/http.ts:13-21`) trusts the leftmost IP in `X-Forwarded-For` (`xff.split(",")[0].trim()`), which is client-spoofable when Nginx uses `proxy_add_x_forwarded_for` (`nginx/streamcore.conf:29`). |
| **Proxy Header Spoofing** | **FINDING (P2)** | `src/pages/api/play/[itemId].ts:33` falls back to `X-Accel-Redirect` if `request.headers["x-streamcore-proxy"] === "nginx"` even in `development`, and if Next.js port `3000` is directly reachable, an attacker can probe internal paths. |

---

## 2. Detailed Technical Findings (Phase 2)

### `SC-WEB-001` — Missing HTTP Security Headers & Content Security Policy (P1 / High)
- **CWE**: CWE-693 (Protection Mechanism Failure) | **CVSS v4.0**: `CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:A/VC:L/VI:L/VA:N/SC:N/SI:N/SA:N` (5.1)
- **Location**: `next.config.ts`, `nginx/streamcore.conf`
- **Evidence**: `rg` search across `src/`, `nginx/`, and `next.config.ts` returned zero occurrences of `Content-Security-Policy`, `X-Frame-Options`, `Strict-Transport-Security`, `X-Content-Type-Options`, or `Referrer-Policy`.
- **Remediation**: Add `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security` (at TLS-terminating Nginx), and a strict `Content-Security-Policy` in `nginx/streamcore.conf` or `next.config.ts` `headers()`.

### `SC-WEB-002` — Client-Spoofable `X-Forwarded-For` in `getClientIp()` (P1 / High)
- **CWE**: CWE-290 (Authentication Bypass by Spoofing) | **CVSS v4.0**: `CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:N/VI:L/VA:L/SC:N/SI:N/SA:N` (6.9)
- **Location**: `src/lib/http.ts:13-21`, `nginx/streamcore.conf:29`
- **Evidence**: `nginx/streamcore.conf:29` sets `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;` (appending to any client-supplied `X-Forwarded-For`). `src/lib/http.ts:16` reads `xff.split(",")[0].trim()` (the leftmost, client-controlled value).
- **Impact**: An attacker can spoof `X-Forwarded-For: 1.2.3.4` on every `/api/auth/request` and `/api/auth/verify` call to bypass IP-based OTP rate limiting and brute-force/SMS-cost protections.
- **Remediation**: Configure Nginx to overwrite `X-Real-IP $remote_addr` (or use `set_real_ip_from` + `$realip_remote_addr`) and read `x-real-ip` (or the rightmost untrusted hop) in `getClientIp()`.

### `SC-WEB-003` — Upload MIME-Type Validation Relies on Client Header Only (P2 / Medium)
- **CWE**: CWE-434 (Unrestricted Upload of File with Dangerous Type) | **CVSS v4.0**: `CVSS:4.0/AV:N/AC:L/AT:N/PR:H/UI:N/VC:N/VI:L/VA:N/SC:N/SI:N/SA:N` (2.3)
- **Location**: `src/app/api/admin/assets/route.ts:24-27`
- **Evidence**: `const ext = ALLOWED_TYPES[file.type];` checks `File.type` (browser-supplied `Content-Type`), without inspecting magic bytes (`89 50 4E 47` for PNG, `FF D8 FF` for JPEG, `RIFF....WEBP` for WebP).
- **Remediation**: Validate magic bytes of `buf` before writing to `BRAND_ASSETS_ROOT`.
