#!/usr/bin/env bash
set -euo pipefail

# StreamCore backup script
# Usage: DATABASE_URL=... MEDIA_ROOT=/srv/streamcore/media BRAND_ASSETS_ROOT=/srv/streamcore/assets ./scripts/backup.sh /path/to/backup-dir

BACKUP_DIR="${1:-./backups/$(date -u +%Y%m%dT%H%M%SZ)}"
MEDIA_ROOT="${MEDIA_ROOT:-/srv/streamcore/media}"
BRAND_ASSETS_ROOT="${BRAND_ASSETS_ROOT:-/srv/streamcore/assets}"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL is required" >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
echo "Backing up PostgreSQL database..."
pg_dump "$DATABASE_URL" --format=custom --file="$BACKUP_DIR/db.dump"

echo "Backing up brand assets..."
if [[ -d "$BRAND_ASSETS_ROOT" ]]; then
  tar -czf "$BACKUP_DIR/assets.tar.gz" -C "$BRAND_ASSETS_ROOT" .
fi

echo "Backing up media..."
if [[ -d "$MEDIA_ROOT" ]]; then
  tar -cf "$BACKUP_DIR/media.tar" -C "$MEDIA_ROOT" .
fi

echo "Backup completed at: $BACKUP_DIR"
