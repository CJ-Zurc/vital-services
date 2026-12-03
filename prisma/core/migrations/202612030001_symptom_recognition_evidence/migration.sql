SET lock_timeout='5s';
SET statement_timeout='30s';
ALTER TABLE ai_intake_drafts ADD COLUMN "analysisRunId" UUID, ADD COLUMN "confirmedRunId" UUID, ADD COLUMN "confirmedOutcome" TEXT;
ALTER TABLE ai_jobs ADD COLUMN "analysisRunId" UUID;
CREATE TABLE ai_analysis_runs (
 id UUID PRIMARY KEY, "draftId" UUID NOT NULL REFERENCES ai_intake_drafts(id) ON DELETE CASCADE,
 "intakeVersion" INTEGER NOT NULL CHECK("intakeVersion">=0),
 outcome TEXT NOT NULL DEFAULT 'pending' CHECK(outcome IN ('pending','succeeded','failed','unavailable')),
 "protectedAnalysis" JSONB, "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 CHECK((outcome='succeeded')=("protectedAnalysis" IS NOT NULL))
);
CREATE INDEX ai_analysis_runs_draft ON ai_analysis_runs("draftId","intakeVersion");
CREATE FUNCTION ai_analysis_result_once() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.outcome<>'pending' OR NEW.id<>OLD.id OR NEW."draftId"<>OLD."draftId" OR NEW."intakeVersion"<>OLD."intakeVersion" OR NEW."createdAt"<>OLD."createdAt" THEN
  RAISE EXCEPTION 'analysis result is immutable' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER ai_analysis_result_once BEFORE UPDATE ON ai_analysis_runs FOR EACH ROW EXECUTE FUNCTION ai_analysis_result_once();
CREATE TABLE ai_symptom_evidence (
 "submissionId" UUID PRIMARY KEY REFERENCES ai_submissions(id) ON DELETE CASCADE,
 "protectedEvidence" JSONB NOT NULL, outcome TEXT NOT NULL CHECK(outcome IN ('succeeded','failed','pending','skipped','unavailable')),
 comparable BOOLEAN NOT NULL, corrected BOOLEAN NOT NULL, "recognizedCount" INTEGER NOT NULL CHECK("recognizedCount">=0),
 "modelVersions" JSONB NOT NULL, CHECK(NOT comparable OR outcome='succeeded'), CHECK(NOT corrected OR comparable)
);
CREATE TABLE ai_symptom_facts (
 "submissionId" UUID NOT NULL REFERENCES ai_symptom_evidence("submissionId") ON DELETE CASCADE,
 "conceptId" TEXT NOT NULL, name TEXT NOT NULL, action TEXT NOT NULL CHECK(action IN ('recognized','addition','removal','change')),
 PRIMARY KEY("submissionId","conceptId",action)
);
CREATE INDEX ai_symptom_facts_action ON ai_symptom_facts(action,"conceptId");
CREATE FUNCTION ai_symptom_evidence_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'submitted symptom evidence is immutable' USING ERRCODE='23514'; END $$;
CREATE TRIGGER ai_symptom_evidence_immutable BEFORE UPDATE ON ai_symptom_evidence FOR EACH ROW EXECUTE FUNCTION ai_symptom_evidence_immutable();
CREATE TRIGGER ai_symptom_facts_immutable BEFORE UPDATE ON ai_symptom_facts FOR EACH ROW EXECUTE FUNCTION ai_symptom_evidence_immutable();
