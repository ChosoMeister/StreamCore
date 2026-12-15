# Phase 6 — Defensive Security & Database Hardening (`@15-blue-team-defense`)

**Target**: StreamCore  
**Branch**: `main` | **Commit**: `451c5227125df4fc990b64ce13f8c6d644cf67cc`

---

## 1. PostgreSQL & Defensive Posture

| Control | Status | Evidence & Observation |
|---|---|---|
| **Least-Privilege DB Role** | **FINDING (P2)** | `docker-compose.prod.yml:6-8` uses `POSTGRES_USER` (`streamcore`) as both the DB owner/superuser and the runtime application role. |
| **Query Timeouts** | **FINDING (P2)** | `src/db/index.ts:13-18` sets `idleTimeoutMillis: 30000` and `connectionTimeoutMillis: 5000`, but **no `statement_timeout`** or `lock_timeout`. |
| **Database Audit Logging** | **FINDING (P2)** | No `pgaudit` or `log_statement` configuration in `docker-compose.prod.yml`; no `audit_logs` table in `src/db/schema.ts`. |
| **Background Workers** | **N/A** | No separate worker daemon exists; all tasks run in-process in Next.js. |
| **Blast Radius / Lateral Movement** | **PARTIAL** | `db` is isolated on `internal` Docker network, and `MEDIA_ROOT` is `:ro`, limiting filesystem tampering if `app` is compromised. However, `app` has full DB owner privileges and RW access to `BRAND_ASSETS_ROOT`. |

---

## 2. Findings (Phase 6)

### `SC-DEF-001` — Application Connects as PostgreSQL Database Owner/Superuser (P2 / Medium)
- **CWE**: CWE-250 | **CVSS v4.0**: `CVSS:4.0/AV:N/AC:H/AT:N/PR:L/UI:N/VC:H/VI:H/VA:N/SC:N/SI:N/SA:N` (6.0)
- **Location**: `docker-compose.prod.yml:6-8`
- **Remediation**: Create a dedicated least-privilege runtime role (`streamcore_app`) with `SELECT, INSERT, UPDATE, DELETE` only, reserving the owner role for migrations (`scripts/migrate.ts`).

### `SC-DEF-002` — Missing PostgreSQL `statement_timeout` & Admin Audit Trail (P2 / Medium)
- **CWE**: CWE-400 / CWE-778 | **CVSS v4.0**: `CVSS:4.0/AV:N/AC:L/AT:N/PR:L/UI:N/VC:N/VI:N/VA:L/SC:N/SI:N/SA:N` (5.3)
- **Location**: `src/db/index.ts:13-18`, `src/db/schema.ts`
- **Remediation**: Configure `statement_timeout=15000` on the `pg.Pool` or PostgreSQL user, and add an append-only `audit_logs` table for all `/api/admin/*` mutations.
