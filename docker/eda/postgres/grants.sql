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

-- Original evidence: API inserts at booking; worker finalizes only pending background runs through the DB guard.
SELECT format('REVOKE ALL ON TABLE public.%I FROM %I, %I', t, :'api_role', :'worker_role')
FROM (VALUES ('ai_analysis_runs'),('ai_symptom_evidence'),('ai_symptom_facts')) AS tables(t)
WHERE to_regclass('public.'||t) IS NOT NULL
\gexec
SELECT format('GRANT SELECT, INSERT ON TABLE public.%I TO %I',t,:'api_role')
FROM (VALUES ('ai_analysis_runs'),('ai_symptom_evidence'),('ai_symptom_facts')) AS tables(t)
WHERE to_regclass('public.'||t) IS NOT NULL
\gexec
SELECT format('GRANT SELECT ON TABLE public.%I TO %I',t,:'worker_role')
FROM (VALUES ('ai_analysis_runs'),('ai_symptom_evidence'),('ai_symptom_facts')) AS tables(t)
WHERE to_regclass('public.'||t) IS NOT NULL
\gexec
SELECT format('GRANT UPDATE(outcome,"protectedAnalysis") ON TABLE public.ai_analysis_runs TO %I',:'worker_role')
WHERE to_regclass('public.ai_analysis_runs') IS NOT NULL
\gexec

SELECT format('GRANT UPDATE("protectedEvidence",outcome,"recognizedCount","modelVersions") ON TABLE public.ai_symptom_evidence TO %I',:'worker_role')
WHERE to_regclass('public.ai_symptom_evidence') IS NOT NULL
\gexec
SELECT format('GRANT INSERT ON TABLE public.ai_symptom_facts TO %I',:'worker_role')
WHERE to_regclass('public.ai_symptom_facts') IS NOT NULL
\gexec
