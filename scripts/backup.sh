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

umask 077
mkdir -p "$BACKUP_DIR"
echo "Backing up PostgreSQL database..."
pg_dump "$DATABASE_URL" --format=custom --file="$BACKUP_DIR/db.dump"

if [[ -n "${BACKUP_PASSPHRASE:-}" ]]; then
  echo "Encrypting database dump..."
  openssl enc -aes-256-cbc -pbkdf2 -salt -in "$BACKUP_DIR/db.dump" -out "$BACKUP_DIR/db.dump.enc" -pass env:BACKUP_PASSPHRASE
  rm -f "$BACKUP_DIR/db.dump"
fi

echo "Backing up brand assets..."
if [[ -d "$BRAND_ASSETS_ROOT" ]]; then
  tar -czf "$BACKUP_DIR/assets.tar.gz" -C "$BRAND_ASSETS_ROOT" .
fi

echo "Backing up media..."
if [[ -d "$MEDIA_ROOT" ]]; then
  tar -cf "$BACKUP_DIR/media.tar" -C "$MEDIA_ROOT" .
fi

echo "Generating SHA-256 manifest..."
rm -f "$BACKUP_DIR/SHA256SUMS"
TMP_SUMS="$(mktemp)"
(cd "$BACKUP_DIR" && (sha256sum * 2>/dev/null || shasum -a 256 *) > "$TMP_SUMS")
mv "$TMP_SUMS" "$BACKUP_DIR/SHA256SUMS"

echo "Backup completed at: $BACKUP_DIR"
