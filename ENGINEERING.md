# Implementation contract

Use one Next.js TypeScript application with server routes, PostgreSQL and Drizzle, Tailwind and shadcn/ui. Use native HTML video, progressive MP4 and the existing Nginx. Compose runs the app and DB. Keep auth, catalog, access, import, playback, reports and settings as internal modules. The app scans metadata only. Nginx reads video bytes. Use a local disk and a small read-only mount for the app. No queue infrastructure.

## Relational model

Use UUID keys, UTC timestamps, foreign keys and migrations. Enforce constraints in storage as well as in forms.

| Table | Core columns and constraints |
|---|---|
| users | id, mobile_e164 unique, username unique case-insensitive, first_name, last_name, role, admin_approved, active, verified_at |
| otp_challenges | id, mobile_e164, code_hmac, expires_at, attempts, consumed_at, delivery_state |
| sessions | token_hash unique, user_id, expires_at, revoked_at |
| categories | id, name, sort |
| titles | id, slug unique stable, kind course/single, category_id, title, description, cover_key, access_mode, published_at, created_at |
| chapters | id, title_id, source_folder, title, sort, unique(title_id,source_folder) |
| media | id, relative_path unique, size, mtime, duration_ms, status, last_checked |
| items | id, title_id, chapter_id nullable, media_id unique, label, sort, published_at |
| grants, favorites | separate tables each unique(user_id,title_id) |
| plays | id, user_id, item_id, started_at, last_at, last_seq, active_ms |
| progress | unique(user_id,item_id), last_position_ms, merged_ranges, updated_at |
| settings | singleton, brand_name, theme, logo_key, hero_title_id, locale_default |

One single has exactly one item at publication and no chapter. Course items require a chapter from the same title. Validate at transaction boundaries. Index session expiry, OTP lookups, published title lookup and plays by user/item/time. Preserve historical progress when metadata changes. Never match identity by display name.

## Routes and authorization

- POST /api/auth/request, /verify and /logout under /api/auth. Normalize Persian/Arabic digits and Iranian mobile forms before comparison. Use Kavenegar VerifyLookup with an approved template, server-only key, HTTPS, redacted request logs and no production bypass. Suggested initial limits are a 6-digit cryptographic code, 120s TTL, 60s resend delay and 5 attempts. Rate limit by mobile and IP in PostgreSQL with an overall SMS budget. Invalidate older challenges on resend. Consume atomically. Use a secret-keyed HMAC, opaque rotating sessions, Secure HttpOnly SameSite cookies, origin/CSRF checks and same-origin relative return paths. Recheck active status per request. Initial admin via explicit local CLI only.
- GET /api/catalog, /api/titles/{slug}, GET /api/play/{itemId}, PUT /api/favorites/{titleId}. Use one server-side policy for lists, metadata, thumbnails, playback, progress and favorites. Avoid leaking inaccessible titles via counts or caches. API denial 401/404. Page denial redirects anonymous users to login. Use private no-store for sensitive responses.
- POST /api/admin/scan with title ID or singles mode returns a preview. POST /api/admin/import accepts chosen preview identifiers, rechecks paths and metadata server-side and inserts drafts transactionally. Admin only for all management routes including reports and exports.
- POST /api/plays begins at actual playback. POST /api/plays/{id}/progress validates ownership, access, sequence and intervals. GET /api/admin/reports and /api/admin/reports.xlsx use identical filters. Guard spreadsheet formula injection and export phones as text.

## Folder import

For courses derive courses/{stable-slug}/{ordered-chapter}/{ordered-item}.mp4 from server state. For singles use singles/{name}.mp4 with a generated stable slug. Parse numeric prefixes for natural order and display suggestions. Allow Persian UTF-8 filenames. Never derive titles from input as HTML. Scan only those depths, skip hidden, partial, empty, changing, nonregular and symlink files or directories. Require canonical paths strictly below the configured root. Use a trusted operator for storage and disallow writes to live files during scan. Probe new MP4s using ffprobe with argument arrays, bounded time and concurrency, local-only protocols, no shell. Require readable duration and supported browser baseline H.264 with AAC or no audio. Flag other codecs for manual review. Do not transcode, overwrite, move or delete files. A metadata probe cannot prove every frame decodes.

Preview new, unchanged, changed, missing and unsupported separately. Recheck before commit. Rescans preserve titles, ordering, IDs and access. Changed files require explicit review before playback. Missing files become unavailable, never remove progress. Treat renamed paths as missing plus new. Do not silently link replacements. New episodes on published courses stay hidden until explicitly published. Process 200 files in bounded batches if needed. No persistent watcher.

## Byte delivery

GET /api/play/{itemId} checks session, access, publication, item and file state for every request including Range and HEAD. Resolve only the stored relative path. Build X-Accel-Redirect under /_private_media/ with each validated path segment UTF-8 URI encoded once. Reject ambiguous separators, controls, dot components and malformed encoding. No arbitrary path in public URLs. Return empty body and video/mp4. Ensure the final response is private and not cached by proxies. Nginx serves the file through its internal location. Do not proxy bytes through Node. Test Persian filenames and seeking through the actual proxy. Access revocation blocks subsequent requests. Previously delivered bytes and already open transfers cannot be recalled.

## Watch accounting

Send position, played interval, playback rate, sequence and elapsed active time every 10 seconds and on pause, seek boundary, end and pagehide. Start a fresh interval after seek, exclude pauses and buffering. Reject duplicate/out-of-order events and unreasonable duration/rate against server elapsed time. Serialize updates per user/item. Merge overlapping content intervals for coverage, retain active wall time separately including rewatches. Coverage = union length divided by duration. Course coverage = total covered milliseconds divided by total published duration. Keep last position separate. Count a play once per playback session with positive activity, never per heartbeat or pause. Use a 90% completion indicator, not an access gate. Date filters select activity by play start in report timezone, with lifetime coverage clearly labeled. Allow concurrent sessions in v1.
