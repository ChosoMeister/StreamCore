# Prioritized Remediation Roadmap

## P0 — Critical (Immediate / Before Production Launch)
1. **`SC-SUP-001`**: Upgrade `next` (`15.3.3` → `>=15.5.21`) and `drizzle-orm` (`0.44.2` → `>=0.45.2`); run `pnpm test` and `pnpm build`.

## P1 — High (Sprint 1 / Pre-Scale)
2. **`SC-WEB-002`**: Fix `getClientIp()` in `src/lib/http.ts` + Nginx `X-Real-IP` so `X-Forwarded-For` cannot be spoofed to bypass OTP rate limits.
3. **`SC-INF-001`**: Add Nginx `limit_req_zone`, `limit_conn_zone`, `client_max_body_size`, and proxy timeouts in `nginx/streamcore.conf`.
4. **`SC-WEB-001`**: Add `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Strict-Transport-Security`.
5. **`SC-DR-001`**: Encrypt backups (`age`/`gpg`), add SHA-256 verification, and replicate off-site to immutable storage.
6. **`SC-LOG-001`**: Implement structured JSON security/audit logging for auth, playback, and `/api/admin/*`.

## P2 — Medium (Sprint 2)
7. **`SC-DEF-001` / `SC-DEF-002`**: Create least-privilege PostgreSQL runtime role and set `statement_timeout`.
8. **`SC-INF-002`**: Add `cap_drop: [ALL]`, `no-new-privileges:true`, and resource limits to `docker-compose.prod.yml`.
9. **`SC-WEB-003`**: Validate image magic bytes in `POST /api/admin/assets`.
10. **`SC-CI-001` / `SC-CI-002`**: Pin GitHub Actions to commit SHAs and add `pnpm audit` + secret scanning to CI.
11. **`SC-PRV-001`**: Implement automated TTL purge for `otp_challenges`, `rate_limits`, and expired `sessions`.

## P3 — Low (Backlog)
12. **`SC-IAM-001`**: Unify suspended-account error response in `/api/auth/verify`.
13. **`SC-SUP-002` / `SC-INF-003` / `SC-SEC-001`**: Pin Docker base images to `@sha256`, add `app` healthcheck, and adopt secret rotation runbook.
