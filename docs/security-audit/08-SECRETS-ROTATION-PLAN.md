# Phase 7 — Secrets Management & Rotation (`@29-secret-rotation-review`)

**Target**: StreamCore  
**Branch**: `main` | **Commit**: `451c5227125df4fc990b64ce13f8c6d644cf67cc`

---

## 1. Secret Inventory (Redacted)

| Secret Type | Env Variable | Location / Consumer | Exposure Status |
|---|---|---|---|
| **PostgreSQL Credentials** | `DATABASE_URL`, `POSTGRES_PASSWORD` | `.env` (untracked), `src/lib/config.ts:5`, `docker-compose.prod.yml:7` | Not in Git; stored in plaintext `.env` on host |
| **Kavenegar SMS API Key** | `KAVENEGAR_API_KEY` | `.env` (untracked), `src/lib/config.ts:11`, `src/modules/auth/sms.ts` | Not in Git; stored in plaintext `.env` |
| **OTP HMAC Secret** | `OTP_HMAC_SECRET` | `.env` (untracked), `src/lib/config.ts:14`, `src/modules/auth/otp.ts:19` | Not in Git; no key versioning |
| **Session Secret** | `SESSION_SECRET` | `.env` (untracked), `src/lib/config.ts:15` | Not in Git; note `session.ts` uses `crypto.randomBytes(32)` + SHA-256 DB lookup |
| **Signed URL Signing Key** | N/A | Not applicable (`X-Accel-Redirect` used) | N/A |

---

## 2. Rotation Plan & Findings

- **`SC-SEC-001` — No Key Versioning or Formal Rotation Runbook for `OTP_HMAC_SECRET` & `KAVENEGAR_API_KEY` (P3 / Low)**
  - **CWE**: CWE-324 (Use of a Key Past its Expiration Date)
  - **Rotation Procedure**:
    1. **Owner**: Platform / DevOps Lead.
    2. **Frequency**: `KAVENEGAR_API_KEY` & `POSTGRES_PASSWORD` every 90 days; `OTP_HMAC_SECRET` every 180 days (or immediately on suspected compromise).
    3. **Zero-Downtime Rollout**:
       - `OTP_HMAC_SECRET`: Because OTP TTL is 120s, rotating during low traffic or supporting dual-key verification (`OTP_HMAC_SECRET_PREV`) prevents 120s login failures.
       - `POSTGRES_PASSWORD`: Create new role/password, update `.env`, rolling-restart `app` replicas, then revoke old password.
       - `KAVENEGAR_API_KEY`: Generate new key in Kavenegar panel, update `.env`, restart `app`, then revoke old key.
    4. **Session Invalidation**: `DELETE FROM sessions;` or `UPDATE sessions SET revoked_at = NOW();` immediately invalidates all active sessions.
    5. **Rollback**: Keep previous `.env` backup in encrypted vault for 24h during rotation window.
