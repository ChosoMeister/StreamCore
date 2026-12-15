-- Least-privilege PostgreSQL runtime role for StreamCore
-- Run as database superuser/owner after migrations.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'streamcore_app') THEN
    CREATE ROLE streamcore_app LOGIN PASSWORD 'CHANGE_ME_STRONG_PASSWORD';
  END IF;
END
$$;

GRANT CONNECT ON DATABASE streamcore TO streamcore_app;
GRANT USAGE ON SCHEMA public TO streamcore_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO streamcore_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO streamcore_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO streamcore_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO streamcore_app;
ALTER ROLE streamcore_app SET statement_timeout = '15s';
ALTER ROLE streamcore_app SET lock_timeout = '5s';
