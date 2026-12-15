# Phase 9 — Backup & Disaster Recovery (`@27-recovery-readiness`)

**Target**: StreamCore  
**Branch**: `main` | **Commit**: `451c5227125df4fc990b64ce13f8c6d644cf67cc`

---

## 1. Backup & Recovery Assessment

| Component | Script / Control | Status | Gap |
|---|---|---|---|
| **PostgreSQL Backup** | `scripts/backup.sh:18` (`pg_dump --format=custom`) | **PARTIAL** | Unencrypted (`db.dump`), local-only, no checksum/integrity verification |
| **MP4 Media & Assets** | `scripts/backup.sh:21-28` (`tar`) | **PARTIAL** | Unencrypted, local-only, no incremental/off-site sync |
| **Config & `.env` Backup** | Not included in `backup.sh` | **FAIL** | `.env` and `nginx/streamcore.conf` not backed up |
| **Off-Site & Immutable Backups** | Not implemented | **FAIL** | Local `./backups/` is vulnerable to host failure and ransomware |
| **Restore Verification** | `scripts/restore.sh` exists | **NOT TESTED** | No automated restore drill or checksum verification |

---

## 2. Proposed RTO / RPO Targets (For Management Approval)

*No approved RTO/RPO targets were found in repository documentation. Proposed targets:*
- **RTO (Recovery Time Objective)**: **4 hours** (rebuild host/containers + restore DB & MP4s).
- **RPO (Recovery Point Objective)**: **24 hours** for daily `pg_dump` (or **1 hour** if WAL archiving is enabled).

---

## 3. Findings (Phase 9)

### `SC-DR-001` — Unencrypted, Local-Only Backups Without Integrity Checks (P1 / High)
- **CWE**: CWE-311 (Missing Encryption of Sensitive Data) | **CVSS v4.0**: `CVSS:4.0/AV:L/AC:L/AT:N/PR:L/UI:N/VC:H/VI:L/VA:H/SC:N/SI:N/SA:N` (6.8)
- **Location**: `scripts/backup.sh:16-28`
- **Remediation**: Encrypt backups (e.g., `age` or `gpg`), generate SHA-256 manifests, replicate to off-site immutable/object storage (e.g., S3 Object Lock), and schedule quarterly isolated restore drills.
