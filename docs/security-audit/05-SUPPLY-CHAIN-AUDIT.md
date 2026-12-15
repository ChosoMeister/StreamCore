# Phase 4 — Software Supply Chain (`@20-supply-chain-security`)

**Target**: StreamCore  
**Branch**: `main` | **Commit**: `451c5227125df4fc990b64ce13f8c6d644cf67cc`  
**SBOM**: `docs/security-audit/sbom.json` (CycloneDX 1.5, 26 direct dependencies)

---

## 1. Dependency & Lockfile Posture

- **Direct Dependencies (`package.json`)**: 12 runtime dependencies, 14 devDependencies, all exact-pinned (no `^` or `~`).
- **Lockfile**: `pnpm-lock.yaml` present; `Dockerfile:12` enforces `pnpm install --frozen-lockfile`.
- **Docker Base Images**: `node:22-alpine` (`Dockerfile:1,6`) and `postgres:17-alpine` (`docker-compose.prod.yml:3`) are **floating tags** (not pinned to SHA256 digests).
- **External JS Resources**: None detected; fonts (`@fontsource/inter`, `@fontsource/vazirmatn`) are bundled locally.
- **Antigravity Skills**: 12 local security skills verified under `/Users/mustafa/.gemini/config/skills/`; no external network execution performed.

---

## 2. Known Vulnerabilities (`pnpm audit --json`)

`pnpm audit --json` exited with code `1` and reported **80 advisories** across direct and transitive dependencies:
- **Critical**: 7 | **High**: 42 | **Moderate**: 29 | **Low**: 2

### Key Reachable Runtime Advisories

| Severity | Package | Installed | Patched | CVE / Advisory | Reachability & Impact |
|---|---|---|---|---|---|
| **CRITICAL** | `next` | `15.3.3` | `>=15.3.6` | React flight protocol RCE | **Reachable**: App Router uses React Server Components |
| **HIGH** | `next` | `15.3.3` | `>=15.5.21` | CVE-2026-44575, CVE-2026-44573, CVE-2026-64641, etc. | **Reachable**: DoS / SSRF / Middleware bypasses in Next.js 15.3.3 |
| **HIGH** | `drizzle-orm` | `0.44.2` | `>=0.45.2` | CVE-2026-39356 | **Low-Moderate**: SQL injection via improperly escaped SQL identifiers (all queries in `src/` use static schema identifiers) |
| **HIGH** | `sharp` | transitive | `>=0.35.0` | CVE-2026-33327, CVE-2026-33328, CVE-2026-35590, CVE-2026-35591 | **Low**: Next.js image optimization transitive dependency |
| **HIGH** | `postcss` | transitive | `>=8.5.12` | CVE-2026-45623 | **Dev/Build-time only**: CSS processing during `pnpm build` |

---

## 3. Findings (Phase 4)

### `SC-SUP-001` — Critical & High CVEs in `next@15.3.3` and `drizzle-orm@0.44.2` (P0 / Critical)
- **CWE**: CWE-1395 (Dependency on Vulnerable Third-Party Component) | **CVSS v4.0**: `CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N` (9.3)
- **Location**: `package.json:22,25`, `pnpm-lock.yaml`
- **Remediation**: Upgrade `next` to `>=15.5.21` (or latest patched 15.x/16.x) and `drizzle-orm` to `>=0.45.2`, then run `pnpm test` and `pnpm build` to verify compatibility.

### `SC-SUP-002` — Unpinned Docker Base Image Tags (P3 / Low)
- **CWE**: CWE-829 (Inclusion of Functionality from Untrusted Control Sphere) | **CVSS v4.0**: `CVSS:4.0/AV:N/AC:H/AT:N/PR:N/UI:N/VC:L/VI:L/VA:N/SC:N/SI:N/SA:N` (3.7)
- **Location**: `Dockerfile:1,6`, `docker-compose.prod.yml:3`
- **Remediation**: Pin `node:22-alpine` and `postgres:17-alpine` to immutable `@sha256:...` digests.
