# Security Coverage Matrix

| Skill | Components Reviewed | Tools Executed | Findings | Coverage | Status | Limitations |
|---|---|---|---|---|---|---|
| `@38-threat-model-review` | Architecture, DFD, Trust Boundaries, MP4 delivery | Manual review | 0 (design) | Full | **PASS** | Static review only |
| `@09-web-security` | 26 API routes, CSRF, XSS, SQLi, Uploads, Exports | Manual review + `rg` | 3 (`SC-WEB-001..003`) | Full | **FAIL** | No live DAST |
| `@28-identity-access-review` | OTP, Sessions, RBAC, 26-endpoint AuthZ Matrix | Manual review | 1 (`SC-IAM-001`) | Full | **PARTIAL** | No runtime pentest |
| `@20-supply-chain-security` | `package.json`, `pnpm-lock.yaml`, `Dockerfile` | `pnpm audit --json`, SBOM | 2 (`SC-SUP-001..002`) | Full | **FAIL** | `trivy`/`osv-scanner` unavailable |
| `@10-cloud-security` | `Dockerfile`, `docker-compose*.yml`, `nginx/*` | Manual review | 3 (`SC-INF-001..003`) | Full | **FAIL** | `hadolint`/`checkov` unavailable; no live load test |
| `@15-blue-team-defense` | `src/db/*`, `drizzle/*`, `docker-compose.prod.yml` | Manual review | 2 (`SC-DEF-001..002`) | Full | **FAIL** | No live DB inspection |
| `@29-secret-rotation-review` | `.env.example`, `src/lib/config.ts`, `git log` | `git log`/`ls-files` | 1 (`SC-SEC-001`) | Full | **PARTIAL** | `gitleaks` unavailable |
| `@32-ci-control-review` | `.github/workflows/ci.yml` | Manual review | 2 (`SC-CI-001..002`) | Full | **FAIL** | GitHub org/repo admin settings not accessible |
| `@27-recovery-readiness` | `scripts/backup.sh`, `scripts/restore.sh` | Manual review | 1 (`SC-DR-001`) | Full | **FAIL** | No live restore drill executed |
| `@36-data-retention-audit` | `src/db/schema.ts`, `reports/export.ts`, `sms.ts` | Manual review | 1 (`SC-PRV-001`) | Full | **FAIL** | No formal privacy policy in repo |
| `@12-log-analysis` | `nginx/streamcore.conf`, `src/app/api/**` | Manual review | 1 (`SC-LOG-001`) | Partial | **FAIL** | Live production logs unavailable |
| `@39-security-report-qa` | All 17 findings, `findings.json`, `sbom.json` | Manual QA | 0 | Full | **PASS** | — |
