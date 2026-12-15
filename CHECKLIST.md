# StreamCore MVP v1.0 — Implementation & Acceptance Checklist

## Vertical Increments
- [x] **Increment 1**: Compose, typed config, Drizzle schema & migrations, explicit admin bootstrap CLI, fake/Kavenegar SMS, OTP & session auth, access policy, i18n/theme shell, integration tests.
- [x] **Increment 2**: Protected MP4 `X-Accel-Redirect` endpoint (`GET/HEAD /api/play/[itemId]`), Nginx internal config (`nginx/streamcore.conf`), path encoding & negative tests.
- [x] **Increment 3**: Admin CRUD APIs, `ffprobe` & folder scanner/importer, Excel user/grant preview & commit, dev seed (`scripts/seed-dev.ts`), integration tests.
- [x] **Increment 4**: Branded responsive Home, `/course/[slug]`, `/watch/[slug]`, `VideoPlayer`, resume/deep-link, watch accounting & interval merging, integration tests.
- [x] **Increment 5**: Reports API & XLSX export with formula-injection guard, `/admin` dashboard, `scripts/backup.sh`, `scripts/restore.sh`, `docs/ADMIN-GUIDE.md`, integration tests.

## Acceptance Checklist (01–18)
| ID | Status | Evidence / Notes |
|---|---|---|
| 01 | **Pass** | Verified in `tests/import-and-excel.test.ts` (10+5 course + 1 single, natural order `1..10`) |
| 02 | **Pass** | Verified in `tests/import-and-excel.test.ts` (rescan preserves IDs/labels, zero public drafts) |
| 03 | **Pass** | Verified in `tests/import-and-excel.test.ts` (skips `.part`/symlink, flags empty/broken) |
| 04 | **Pass** | Verified in `tests/import-and-excel.test.ts` (marks `unavailable`, preserves `progress`) |
| 05 | **Pass (App) / Blocked (Nginx)** | App redirects anonymous users to `/login` and returns `401`/`404`; Nginx `/_private_media/` 404 requires live Nginx |
| 06 | **Pass** | Verified in `tests/auth-and-access.test.ts` (expired, wrong, replayed, concurrent, resend flood, outage) |
| 07 | **Pass** | Verified in `tests/auth-and-access.test.ts` (ordinary, approved, selected, suspended vs all 3 modes) |
| 08 | **Pass** | Verified in `tests/import-and-excel.test.ts` (duplicate phones, Persian digits, blank rows, unknown slug) |
| 09 | **Blocked (Nginx)** | `X-Accel-Redirect` & UTF-8 encoding verified in `tests/playback-xaccel.test.ts`; live `206` Range requires Nginx |
| 10 | **Pass (Unit/Build)** | Player resume, `?episode=`, prev/next, auto-advance implemented; browser E2E not run |
| 11 | **Pass** | Verified in `tests/watch-accounting.test.ts` (0–10s twice + 90–100s -> 20% coverage) |
| 12 | **Pass** | Verified in `tests/watch-accounting.test.ts` (50/100 + 0/400 -> 10% course coverage) |
| 13 | **Pass (Unit)** | `canAccessTitle` & `/api/play`, `/api/plays/[id]/progress`, `/api/favorites` enforce active access per request |
| 14 | **Pass** | Verified in `tests/reports-export.test.ts` (text mobile cell, `'` prefix on formula-like name) |
| 15 | **Pass (Build)** | Responsive layout, `fa`/`en`, light/dark, search, hero implemented; visual browser check not run |
| 16 | **Blocked (Docker)** | `docker-compose.yml`, `backup.sh`, `restore.sh` provided; Docker daemon not running locally |
| 17 | **Blocked (Staging)** | 200-file staging & concurrency load test requires target staging server |
| 18 | **Pass** | Concurrent `plays` sessions allowed by design (no takeover/lock) |
