-- Explicit post-migration DML only. Never grant ownership, CREATE or migration-table access.
GRANT USAGE ON SCHEMA public TO :"api_role", :"worker_role";
SELECT format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE %I.%I TO %I, %I',
  schemaname, tablename, :'api_role', :'worker_role')
FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
\gexec
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO :"api_role", :"worker_role";

-- The notification receiver accepts identifiers; only the worker mutates delivery state.
SELECT format('REVOKE ALL ON TABLE public.xendit_webhook_notifications FROM %I, %I', :'api_role', :'worker_role')
WHERE to_regclass('public.xendit_webhook_notifications') IS NOT NULL
\gexec
SELECT format('GRANT SELECT, INSERT ON TABLE public.xendit_webhook_notifications TO %I', :'api_role')
WHERE to_regclass('public.xendit_webhook_notifications') IS NOT NULL
\gexec
SELECT format('GRANT SELECT, UPDATE ON TABLE public.xendit_webhook_notifications TO %I', :'worker_role')
WHERE to_regclass('public.xendit_webhook_notifications') IS NOT NULL
\gexec
