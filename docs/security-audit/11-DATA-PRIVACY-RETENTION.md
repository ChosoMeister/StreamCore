# Phase 10 — Data Privacy & Retention (`@36-data-retention-audit`)

**Target**: StreamCore  
**Branch**: `main` | **Commit**: `451c5227125df4fc990b64ce13f8c6d644cf67cc`

---

## 1. Personal Data (PII) Inventory

| Data Element | Classification | Storage Location | Third-Party Sharing |
|---|---|---|---|
| **Employee Names & Mobile Numbers** | Confidential PII | PostgreSQL `users` table; Excel exports (`/api/admin/reports.xlsx`) | Kavenegar SMS API (`mobileE164` + OTP) |
| **OTP & Session Records** | Restricted Auth | PostgreSQL `otp_challenges`, `sessions` (hashed) | None |
| **Learning Analytics & Viewing History** | Internal / PII | PostgreSQL `plays`, `progress`, `user_presence_minutes` | None |
| **IP Addresses** | Internal / PII | Nginx access logs; `rate_limits` keys (`otp:ip:<ip>`) | None |

---

## 2. Retention & Deletion Gaps

- **No Documented Retention Policy**: No privacy policy or retention schedule exists in the repository.
- **Unbounded Table Growth**: `otp_challenges`, `sessions`, `plays`, and `rate_limits` have no automated purge/TTL job.
- **Third-Party Sharing**: `mobileE164` is transmitted to Kavenegar (`src/modules/auth/sms.ts`).

---

## 3. Findings (Phase 10)

### `SC-PRV-001` — No Automated Retention / Purge Policy for OTP, Session, and Analytics PII (P2 / Medium)
- **CWE**: CWE-359 (Exposure of Private Personal Information) | **CVSS v4.0**: `CVSS:4.0/AV:N/AC:H/AT:N/PR:H/UI:N/VC:L/VI:N/VA:N/SC:N/SI:N/SA:N` (2.0)
- **Location**: `src/db/schema.ts`
- **Remediation**: Define a documented retention policy (e.g., purge expired `otp_challenges` and `rate_limits` > 7 days, revoked `sessions` > 30 days) and implement a scheduled cleanup job.
