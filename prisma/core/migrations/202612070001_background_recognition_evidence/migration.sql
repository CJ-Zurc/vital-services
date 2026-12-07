SET lock_timeout='5s';
SET statement_timeout='30s';
ALTER TABLE ai_symptom_evidence
 ADD COLUMN "reviewStatus" TEXT NOT NULL DEFAULT 'historical',
 ADD COLUMN "originalRunId" UUID,
 ADD CONSTRAINT ai_background_evidence_shape CHECK (
  "reviewStatus"='historical' AND "originalRunId" IS NULL OR
  "reviewStatus"='not_patient_reviewed' AND "originalRunId" IS NOT NULL AND NOT comparable AND NOT corrected
  AND (outcome IN ('pending','succeeded','failed')) AND (outcome='succeeded' OR "recognizedCount"=0)
 );
CREATE FUNCTION ai_background_evidence_once() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD."reviewStatus"<>'not_patient_reviewed' OR OLD.outcome<>'pending'
 OR NEW.outcome NOT IN ('succeeded','failed')
 OR NEW."submissionId"<>OLD."submissionId" OR NEW."reviewStatus"<>OLD."reviewStatus"
 OR NEW."originalRunId" IS DISTINCT FROM OLD."originalRunId"
 OR NEW.comparable OR NEW.corrected THEN
  RAISE EXCEPTION 'submitted symptom evidence is immutable' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER ai_symptom_evidence_immutable ON ai_symptom_evidence;
CREATE TRIGGER ai_symptom_evidence_immutable BEFORE UPDATE ON ai_symptom_evidence FOR EACH ROW EXECUTE FUNCTION ai_background_evidence_once();
