CREATE TABLE patient_directory_state (id INTEGER PRIMARY KEY CHECK(id=1),generation TEXT,"requestedVersion" BIGINT NOT NULL DEFAULT 0,"publishedVersion" BIGINT NOT NULL DEFAULT -1,"refreshedAt" TIMESTAMP(3));
INSERT INTO patient_directory_state(id) VALUES(1);
CREATE TABLE patient_directory_entries (generation TEXT NOT NULL,"patientId" TEXT NOT NULL REFERENCES vital_patients("userId") ON DELETE CASCADE,"authId" TEXT NOT NULL,name TEXT NOT NULL,PRIMARY KEY(generation,"patientId"));
CREATE INDEX patient_directory_member ON patient_directory_entries("patientId");
