# Phase 5 — Infrastructure & Container Security (`@10-cloud-security`)

**Target**: StreamCore  
**Branch**: `main` | **Commit**: `451c5227125df4fc990b64ce13f8c6d644cf67cc`

---

## 1. Container & Network Security Review

| Control | Status | Evidence & Observation |
|---|---|---|
| **Non-Root Execution** | **PASS** | `Dockerfile:21,28` creates and runs as `nextjs` (UID 1001). |
| **Docker Socket Exposure** | **PASS** | `/var/run/docker.sock` is not mounted. |
| **PostgreSQL Network Exposure** | **PASS** | `db` in `docker-compose.prod.yml:11-12` is only on `internal` bridge network with no host `ports:`. |
| **App Port Binding** | **PASS** | `docker-compose.prod.yml:36` binds `127.0.0.1:3000-3001:3000` (localhost only). |
| **Media Volume Permissions** | **PASS** | `MEDIA_ROOT` is mounted `:ro` (`docker-compose.prod.yml:40`). |
| **Container Hardening** | **FINDING (P2)** | `docker-compose.prod.yml` lacks `read_only: true`, `cap_drop: [ALL]`, `security_opt: [no-new-privileges:true]`, and `mem_limit`/`cpus` resource limits. |
| **App Healthcheck** | **FINDING (P3)** | `db` has a `healthcheck`, but `app` in `docker-compose.prod.yml:19-43` has no `healthcheck`. |
| **Nginx TLS & Limits** | **FINDING (P1)** | `nginx/streamcore.conf` has no TLS (`listen 443 ssl`), no `limit_req_zone` / `limit_conn_zone`, no `client_max_body_size`, and no `proxy_read_timeout`/`proxy_send_timeout` tuning. |

---

## 2. 1,000 Concurrent Users Capacity & DoS Readiness

*Note: All figures below are **estimated** from configuration review; no live load testing was performed.*

- **MP4 Streaming Bandwidth**: Handled by Nginx `sendfile on` + `open_file_cache` (`nginx/streamcore.conf:11-19`), which offloads video bytes from Node.js. At 1,000 concurrent viewers streaming 2–5 Mbps MP4s, sustained egress is **2–5 Gbps** (requires 10 Gbps NIC and sufficient `worker_connections`).
- **HTTP Range Request Abuse**: No `limit_req` or `limit_conn` in `nginx/streamcore.conf`; an attacker can open thousands of concurrent `Range: bytes=0-` requests to exhaust Nginx worker connections or file descriptors.
- **Database Connection Pool**: 2 `app` replicas × `DB_POOL_MAX=15` (`docker-compose.prod.yml:31`) = **30 connections** (well within PostgreSQL default `max_connections=100`).
- **Synchronous `ffprobe` / Admin Scan**: `POST /api/admin/scan` runs `ffprobe` synchronously in Node.js; concurrent admin scans can saturate CPU.

---

## 3. Findings (Phase 5)

### `SC-INF-001` — Missing Nginx Rate/Connection Limiting & Body/Timeout Controls (P1 / High)
- **CWE**: CWE-770 (Allocation of Resources Without Limits or Throttling) | **CVSS v4.0**: `CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:N/VI:N/VA:H/SC:N/SI:N/SA:N` (8.7)
- **Location**: `nginx/streamcore.conf`
- **Remediation**: Add `limit_req_zone` on `/api/auth/` and `/api/`, `limit_conn_zone` on `/api/play/`, `client_max_body_size 10m;`, and explicit `proxy_connect_timeout` / `proxy_read_timeout`.

### `SC-INF-002` — Missing Container Capabilities Drop, `no-new-privileges`, and Resource Limits (P2 / Medium)
- **CWE**: CWE-250 (Execution with Unnecessary Privileges) | **CVSS v4.0**: `CVSS:4.0/AV:L/AC:H/AT:N/PR:L/UI:N/VC:L/VI:L/VA:L/SC:N/SI:N/SA:N` (4.5)
- **Location**: `docker-compose.prod.yml:19-43`
- **Remediation**: Add `cap_drop: [ALL]`, `security_opt: ["no-new-privileges:true"]`, `read_only: true` (with `tmpfs: ["/tmp"]`), and `mem_limit` / `cpus` limits.

### `SC-INF-003` — Missing Docker Healthcheck for `app` Service (P3 / Low)
- **CWE**: CWE-693 | **CVSS v4.0**: `CVSS:4.0/AV:N/AC:H/AT:N/PR:N/UI:N/VC:N/VI:N/VA:L/SC:N/SI:N/SA:N` (2.7)
- **Location**: `docker-compose.prod.yml:19-43`
- **Remediation**: Add a `healthcheck` probing `http://127.0.0.1:3000/login` or a dedicated `/api/health` endpoint.
