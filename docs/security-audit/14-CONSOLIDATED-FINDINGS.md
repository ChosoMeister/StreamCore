# Consolidated Security Findings

**Target**: StreamCore | **Branch**: `main` | **Commit**: `451c5227125df4fc990b64ce13f8c6d644cf67cc`

Total Findings: **15** (P0: 1, P1: 5, P2: 6, P3: 3, P4: 0)

| ID | Title | Skill | Priority | Severity | Status | CWE | Location |
|---|---|---|---|---|---|---|---|
| `SC-SUP-001` | Critical & High CVEs in `next@15.3.3` & `drizzle-orm@0.44.2` | `@20-supply-chain-security` | P0 | Critical | CONFIRMED | CWE-1395 | `package.json:22,25` |
| `SC-WEB-001` | Missing HTTP Security Headers & CSP | `@09-web-security` | P1 | High | CONFIRMED | CWE-693 | `nginx/streamcore.conf`, `next.config.ts` |
| `SC-WEB-002` | Client-Spoofable `X-Forwarded-For` in `getClientIp()` | `@09-web-security` | P1 | High | CONFIRMED | CWE-290 | `src/lib/http.ts:13-21` |
| `SC-INF-001` | Missing Nginx Rate/Connection Limiting & Timeouts | `@10-cloud-security` | P1 | High | CONFIRMED | CWE-770 | `nginx/streamcore.conf` |
| `SC-DR-001` | Unencrypted, Local-Only Backups Without Integrity Checks | `@27-recovery-readiness` | P1 | High | CONFIRMED | CWE-311 | `scripts/backup.sh:16-28` |
| `SC-LOG-001` | Absence of Structured Security & Admin Audit Logging | `@12-log-analysis` | P1 | High | CONFIRMED | CWE-778 | `src/app/api/**`, `nginx/streamcore.conf` |
| `SC-WEB-003` | Upload MIME Validation Relies on Client Header Only | `@09-web-security` | P2 | Medium | CONFIRMED | CWE-434 | `src/app/api/admin/assets/route.ts:24-27` |
| `SC-INF-002` | Missing Container Capabilities Drop & Resource Limits | `@10-cloud-security` | P2 | Medium | CONFIRMED | CWE-250 | `docker-compose.prod.yml:19-43` |
| `SC-DEF-001` | App Connects as PostgreSQL Database Owner/Superuser | `@15-blue-team-defense` | P2 | Medium | CONFIRMED | CWE-250 | `docker-compose.prod.yml:6-8` |
| `SC-DEF-002` | Missing PostgreSQL `statement_timeout` & Audit Trail | `@15-blue-team-defense` | P2 | Medium | CONFIRMED | CWE-400 | `src/db/index.ts:13-18` |
| `SC-CI-001` | GitHub Actions Not Pinned to Commit SHAs | `@32-ci-control-review` | P2 | Medium | CONFIRMED | CWE-829 | `.github/workflows/ci.yml:21-26` |
| `SC-CI-002` | Missing Security Scanning Gates in CI | `@32-ci-control-review` | P2 | Medium | CONFIRMED | CWE-1395 | `.github/workflows/ci.yml` |
| `SC-PRV-001` | No Automated Retention / Purge Policy for PII Tables | `@36-data-retention-audit` | P2 | Medium | CONFIRMED | CWE-359 | `src/db/schema.ts` |
| `SC-IAM-001` | Suspended Account Enumeration in `/api/auth/verify` | `@28-identity-access-review` | P3 | Low | CONFIRMED | CWE-204 | `src/app/api/auth/verify/route.ts:38-44` |
| `SC-SUP-002` | Unpinned Docker Base Image Tags | `@20-supply-chain-security` | P3 | Low | CONFIRMED | CWE-829 | `Dockerfile:1,6` |
| `SC-INF-003` | Missing Docker Healthcheck for `app` Service | `@10-cloud-security` | P3 | Low | CONFIRMED | CWE-693 | `docker-compose.prod.yml:19-43` |
| `SC-SEC-001` | No Key Versioning or Rotation Runbook for Secrets | `@29-secret-rotation-review` | P3 | Low | CONFIRMED | CWE-324 | `src/lib/config.ts:11-15` |
