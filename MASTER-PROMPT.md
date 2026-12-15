# StreamCore MVP | Universal coding agent

Build the working application in the target repository. Read README.md, PRODUCT.fa.md, ENGINEERING.md, OPERATIONS.fa.md and ACCEPTANCE.md next to this prompt. Persian product requirements are authoritative. Inspect existing code and repository instructions before editing. Preserve unrelated work. If the repository is empty, scaffold it. Implement and test, do not stop at a plan.

Scope is one private branded website, two roles, Persian and English, native progressive MP4 from local disk, manual folder import and Kavenegar SMS login. No external VOD, HLS, automatic transcoding, video web uploader, file watcher, simultaneous-play restriction, tenant system, Redis, AI or payments. Use original UI assets and locally hosted licensed fonts. Avoid remote runtime dependencies except configured SMS. Treat all imported names and spreadsheet cells as untrusted.

Work in vertical increments. Keep a runnable app and update a short implementation checklist after each.

1. Establish Compose, typed configuration, DB migrations, explicit admin bootstrap, test-only SMS fake, real Kavenegar adapter, authenticated shell, access matrix and integration tests.
2. Prove a single protected MP4 end to end through Nginx with browser seek, 206 and unauthorized negative tests. Use a tiny generated test fixture only in tests. No public media fallback.
3. Build admin content CRUD, folder preview and idempotent imports, users, Excel and grants. Seed the 10+5 example only in development.
4. Implement branded responsive home, standalone and course playback, deep links, favorites, resume and progress. Complete both locales, themes and keyboard navigation.
5. Deliver reports, Excel export, backup/restore procedure and operational checks. Execute the acceptance checklist on a safe local or staging environment. Avoid real SMS charges or production changes without authorization.

Pin compatible supported dependency versions and commit a lockfile. Supply .env.example with placeholders, reproducible commands, tests, production Compose, Nginx include, migrations, administrator guide and rollback steps. No credentials in Git, logs, screenshots or client bundles. Use a disposable database for tests. Never modify real videos. If credentials or infrastructure are unavailable, continue with fixtures and mark only dependent checks blocked. Do not mark mock results as live validation.

Finish with implemented scope, commands actually run, test evidence, untested items and exact prerequisites for launch. Document assumptions clearly. Preserve the small scope even when optional features seem convenient.
