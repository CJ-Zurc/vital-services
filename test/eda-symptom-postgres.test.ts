import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Pool} from 'pg';
import {captureSymptomEvidence,finalizeBackgroundEvidence} from '../src/eda/modules/intelligence/symptom-evidence.js';
import {symptomReport} from '../src/eda/modules/intelligence/symptom-report.js';
import type {Analysis} from '../src/eda/modules/intelligence/contracts.js';
import {intakeCrypto} from '../src/eda/modules/intelligence/crypto.js';
test('isolated PostgreSQL symptom evidence is immutable atomic unique and reportable without reprocessing', {skip:!process.env.VITAL_AI_TEST_DATABASE_URL},async()=>{
 const url=new URL(process.env.VITAL_AI_TEST_DATABASE_URL!);assert.equal(url.hostname,'127.0.0.1');assert.equal(url.pathname,'/vital_ai_implementation_test');
 const pool=new Pool({connectionString:url.toString()}),db=await pool.connect();
 const schema='symptom_test_'+randomUUID().replaceAll('-','');
 const environment={VITAL_AI_ENCRYPTION_KEYS:JSON.stringify({1:Buffer.alloc(32,7).toString('base64')}),VITAL_AI_ACTIVE_KEY_VERSION:'1'},crypto=intakeCrypto(environment);
 try{
  // Everything, including the isolated schema/migration, is rolled back. Never uses public source tables.
  await db.query('BEGIN');await db.query(`CREATE SCHEMA "${schema}"`);await db.query(`SET LOCAL search_path TO "${schema}"`);
  await db.query('CREATE TABLE appointments(id TEXT PRIMARY KEY);CREATE TABLE pre_consultations("appointmentId" TEXT PRIMARY KEY)');
  await db.query(readFileSync('prisma/core/migrations/202610250001_intelligent_intake/migration.sql','utf8'));
  await db.query(readFileSync('prisma/core/migrations/202612030001_symptom_recognition_evidence/migration.sql','utf8'));
  await db.query(readFileSync('prisma/core/migrations/202612070001_background_recognition_evidence/migration.sql','utf8'));
  const draftId=randomUUID(),runId=randomUUID();
  await db.query('INSERT INTO ai_intake_drafts(id,"patientAuthId","sessionBinding",payload,"expiresAt") VALUES($1,$2,$3,$4,NOW()+INTERVAL \'1 hour\')',[draftId,'synthetic-auth','a'.repeat(64),JSON.stringify(crypto.encrypt({},draftId))]);
  await db.query('INSERT INTO ai_analysis_runs(id,"draftId","intakeVersion") VALUES($1,$2,0)',[runId,draftId]);
  const original:Analysis={concepts:[{id:'head',name:'Headache',assertion:'present',method:'nlp',field:'chiefComplaint'}],versions:{normalization:'symptom-normalization-v2'},candidates:[],flags:[]};
  await db.query('UPDATE ai_analysis_runs SET outcome=\'succeeded\',"protectedAnalysis"=$2 WHERE id=$1',[runId,JSON.stringify(crypto.encrypt(original,runId))]);
  async function rejects(sql:string,args:unknown[],code:string){await db.query('SAVEPOINT expected_failure');await assert.rejects(db.query(sql,args),{code});await db.query('ROLLBACK TO SAVEPOINT expected_failure');}
  await rejects('UPDATE ai_analysis_runs SET outcome=\'failed\',"protectedAnalysis"=NULL WHERE id=$1',[runId],'23514');
  const ids:string[]=[];
  for(let n=0;n<20;n++){
   const id=randomUUID(),appointmentId=randomUUID();ids.push(id);await db.query('INSERT INTO appointments(id) VALUES($1)',[appointmentId]);
   await db.query('INSERT INTO ai_submissions(id,"appointmentId","patientAuthId","intakeVersion","submittedAt","reportDate","expiresAt",payload,"sourceHash") VALUES($1,$2,$3,0,NOW(),\'2026-12-01\',NOW()+INTERVAL \'12 months\',$4,$5)',[id,appointmentId,'synthetic-auth',JSON.stringify(crypto.encrypt({},id)),'a'.repeat(64)]);
   await captureSymptomEvidence(db,id,{id:draftId,version:0,confirmedRunId:runId,confirmedOutcome:'succeeded'},n<5?[]:original.concepts,environment);
  }
  await rejects('UPDATE ai_symptom_evidence SET corrected=FALSE WHERE "submissionId"=$1',[ids[0]],'23514');
  await rejects('INSERT INTO ai_symptom_facts SELECT * FROM ai_symptom_facts WHERE "submissionId"=$1',[ids[0]],'23505');
  // Keep the outer disposable transaction while exercising real grouped PostgreSQL reads.
  const reader={connect:async()=>({query:(sql:string,args?:unknown[])=>/^(BEGIN|COMMIT|ROLLBACK)/.test(sql)?Promise.resolve({rows:[]}):db.query(sql,args),release(){}})} as unknown as Pool;
  const report=await symptomReport(reader,{from:'2026-12-01',to:'2026-12-31',interval:'monthly'});
  assert.equal(report.totals.analyzed,20);assert.equal('corrected' in report.totals,false);assert.equal(report.recognized[0].count,20);assert.equal('removals' in report,false);assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM ai_symptom_evidence WHERE corrected')).rows[0].n,5);
  await db.query('UPDATE ai_submissions SET features=\'{"symptoms":[]}\'::jsonb,status=\'failed\'');
  const after=await symptomReport(reader,{from:'2026-12-01',to:'2026-12-31',interval:'monthly'});assert.deepEqual(after.totals,report.totals);
  const background=randomUUID(),backgroundAppointment=randomUUID(),backgroundRun=randomUUID();
  await db.query('INSERT INTO appointments(id) VALUES($1)',[backgroundAppointment]);
  await db.query('INSERT INTO ai_submissions(id,"appointmentId","patientAuthId","intakeVersion","submittedAt","reportDate","expiresAt",payload,"sourceHash") VALUES($1,$2,$3,0,NOW(),\'2026-12-01\',NOW()+INTERVAL \'12 months\',$4,$5)',[background,backgroundAppointment,'synthetic-auth',JSON.stringify(crypto.encrypt({},background)),'b'.repeat(64)]);
  await db.query('INSERT INTO ai_symptom_evidence("submissionId","protectedEvidence",outcome,comparable,corrected,"recognizedCount","modelVersions","reviewStatus","originalRunId") VALUES($1,$2,\'pending\',false,false,0,\'{}\',\'not_patient_reviewed\',$3)',[background,JSON.stringify(crypto.encrypt({schemaVersion:2,reviewStatus:'not_patient_reviewed'},background)),backgroundRun]);
  await finalizeBackgroundEvidence(db,background,backgroundRun,original,'succeeded',environment);
  await rejects('UPDATE ai_symptom_evidence SET outcome=\'failed\' WHERE "submissionId"=$1',[background],'23514');
  assert.equal((await db.query('SELECT outcome,comparable FROM ai_symptom_evidence WHERE "submissionId"=$1',[background])).rows[0].comparable,false);
  await db.query('SAVEPOINT expiry');await db.query('DELETE FROM ai_submissions WHERE id=$1',[ids[0]]);assert.equal((await db.query('SELECT 1 FROM ai_symptom_evidence WHERE "submissionId"=$1',[ids[0]])).rowCount,0);await db.query('ROLLBACK TO SAVEPOINT expiry');
 }finally{await db.query('ROLLBACK');db.release();await pool.end();}
});
