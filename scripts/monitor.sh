#!/usr/bin/env bash
# One JSON line per sample. Set INTERVAL=10 for continuous monitoring.
set -euo pipefail
compose=(docker compose -f docker-compose.prod.yml)
if [[ -n "${COMPOSE_PROJECT_NAME:-}" ]]; then
  compose+=(-p "$COMPOSE_PROJECT_NAME")
fi
while true; do
  mapfile -t ids < <("${compose[@]}" ps -q)
  if [[ -n "${NGINX_CONTAINER:-}" ]]; then ids+=("$NGINX_CONTAINER"); fi
  if (( ${#ids[@]} == 0 )); then echo "No running services" >&2; exit 1; fi
  samples=$(docker stats --no-stream --format '{"name":"{{.Name}}","cpu":"{{.CPUPerc}}","ram":"{{.MemUsage}}","ram_pct":"{{.MemPerc}}","network":"{{.NetIO}}"}' "${ids[@]}" | paste -sd, -)
  postgres=$("${compose[@]}" exec -T db sh -c 'psql -XAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<'SQL'
SELECT json_build_object(
 'connections',numbackends,'max_connections',current_setting('max_connections')::int,
 'active',(SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND state='active' AND pid<>pg_backend_pid()),
 'waiting_locks',(SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock'),
 'long_queries',(SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND state='active' AND query_start < now()-interval '5 seconds'),
 'cache_hit_pct',round(100.0*blks_hit/nullif(blks_hit+blks_read,0),2),
 'deadlocks',deadlocks,'temp_bytes',temp_bytes,'db_bytes',pg_database_size(current_database()),
 'rollup_until',(SELECT cutoff FROM rollup_state WHERE id=1),
 'exports_pending',(SELECT count(*) FROM report_jobs WHERE status IN ('running','queued')),
 'exports_failed',(SELECT count(*) FROM report_jobs WHERE status='failed'))
FROM pg_stat_database WHERE datname=current_database();
SQL
)
  printf '{"at":"%s","containers":[%s],"postgres":%s}\n' "$(date -u +%FT%TZ)" "$samples" "$postgres"
  [[ "${INTERVAL:-0}" == 0 ]] && break
  sleep "$INTERVAL"
done
