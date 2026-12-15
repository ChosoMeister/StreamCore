#!/usr/bin/env bash
set -euo pipefail

# StreamCore restore script
# Usage: DATABASE_URL=... MEDIA_ROOT=/srv/streamcore/media BRAND_ASSETS_ROOT=/srv/streamcore/assets ./scripts/restore.sh /path/to/backup-dir

BACKUP_DIR="${1:?Usage: restore.sh <backup-dir>}"
MEDIA_ROOT="${MEDIA_ROOT:-/srv/streamcore/media}"
BRAND_ASSETS_ROOT="${BRAND_ASSETS_ROOT:-/srv/streamcore/assets}"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL is required" >&2
  exit 1
fi

echo "Restoring PostgreSQL database..."
pg_restore --clean --if-exists --dbname="$DATABASE_URL" "$BACKUP_DIR/db.dump"

if [[ -f "$BACKUP_DIR/assets.tar.gz" ]]; then
  echo "Restoring brand assets..."
  mkdir -p "$BRAND_ASSETS_ROOT"
  tar -xzf "$BACKUP_DIR/assets.tar.gz" -C "$BRAND_ASSETS_ROOT"
fi

if [[ -f "$BACKUP_DIR/media.tar" ]]; then
  echo "Restoring media..."
  mkdir -p "$MEDIA_ROOT"
  tar -xf "$BACKUP_DIR/media.tar" -C "$MEDIA_ROOT"
fi

echo "Restore completed from: $BACKUP_DIR"
