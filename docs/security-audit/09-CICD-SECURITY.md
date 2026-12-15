# Phase 8 — CI/CD Security (`@32-ci-control-review`)

**Target**: StreamCore  
**Branch**: `main` | **Commit**: `451c5227125df4fc990b64ce13f8c6d644cf67cc`

---

## 1. Repository-Verified Controls (`.github/workflows/ci.yml`)

| Control | Status | Evidence |
|---|---|---|
| **Least-Privilege `GITHUB_TOKEN`** | **PASS** | `permissions: contents: read` at workflow level (`.github/workflows/ci.yml:7-8`). |
| **Untrusted PR Trigger** | **PASS** | Uses `pull_request` (not `pull_request_target`), no secrets passed. |
| **Action Pinning** | **FINDING (P2)** | `actions/checkout@v6`, `pnpm/action-setup@v4`, `actions/setup-node@v6` use mutable major version tags instead of immutable commit SHAs. |
| **Security Quality Gates** | **FINDING (P2)** | CI runs `lint`, `typecheck`, `build`, `test`, but has **no** dependency audit (`pnpm audit`), secret scanning (`gitleaks`), or SAST (`semgrep`) gate. |

## 2. Controls Requiring GitHub Org/Repo Admin Access (Not Verifiable from Repo)
- Branch protection rules on `main` (required reviews, status checks, force-push restrictions).
- GitHub Dependabot / Secret Scanning / Push Protection settings.
- Production deployment environment approvals and runner isolation.

---

## 3. Findings (Phase 8)

### `SC-CI-001` — Third-Party GitHub Actions Not Pinned to Commit SHAs (P2 / Medium)
- **CWE**: CWE-829 | **CVSS v4.0**: `CVSS:4.0/AV:N/AC:H/AT:N/PR:N/UI:N/VC:L/VI:H/VA:N/SC:N/SI:N/SA:N` (6.3)
- **Location**: `.github/workflows/ci.yml:21-26,50-55`
- **Remediation**: Pin all `uses:` actions to full 40-character commit SHAs with version comments.

### `SC-CI-002` — Missing Security Scanning Gates in CI (P2 / Medium)
- **CWE**: CWE-1395 | **CVSS v4.0**: `CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:L/VI:L/VA:N/SC:N/SI:N/SA:N` (5.3)
- **Location**: `.github/workflows/ci.yml`
- **Remediation**: Add `pnpm audit --audit-level=high` and secret scanning (e.g., `gitleaks`) as required CI checks.
