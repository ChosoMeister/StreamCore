# StreamCore Administrator Guide

## 1. Prerequisites
- Node.js 22+, `pnpm` 10+
- PostgreSQL 17+
- `ffmpeg` / `ffprobe`
- Nginx with `X-Accel-Redirect` support

## 2. Initial Setup
1. Copy `.env.example` to `.env` and fill in real secrets (`DATABASE_URL`, `APP_ORIGIN`, `MEDIA_ROOT`, `BRAND_ASSETS_ROOT`, `KAVENEGAR_API_KEY`, `KAVENEGAR_TEMPLATE`, `OTP_HMAC_SECRET`, `SESSION_SECRET`).
2. Create media directories outside the web root:
   ```bash
   mkdir -p /srv/streamcore/media/courses /srv/streamcore/media/singles /srv/streamcore/assets
   ```
3. Run database migrations:
   ```bash
   pnpm db:migrate
   ```
4. Bootstrap the first admin user via local CLI:
   ```bash
   pnpm db:bootstrap-admin --mobile 09123456789 --username admin --first-name Admin --last-name User
   ```
5. Include `nginx/streamcore.conf` inside your Nginx `server {}` block, run `nginx -t`, and reload Nginx.

## 3. Adding Content
1. Create a draft course in Admin (`POST /api/admin/titles` or Admin UI) with a stable `slug` (e.g. `sales`).
2. Upload complete MP4 files via SFTP to `/srv/streamcore/media/courses/<slug>/<chapter>/<episode>.mp4` (or `/srv/streamcore/media/singles/<name>.mp4` for singles).
3. Run **Scan Folder** (`POST /api/admin/scan`), review the preview, and confirm import (`POST /api/admin/import`).
4. Publish episodes and the course when ready.

## 4. Backup & Restore
- Backup: `./scripts/backup.sh /path/to/backup-dir`
- Restore: `./scripts/restore.sh /path/to/backup-dir`

## 5. Rollback
1. Stop the application container (`docker compose -f docker-compose.prod.yml down`).
2. Restore the previous database dump and assets using `./scripts/restore.sh`.
3. Start the previous application image tag.
