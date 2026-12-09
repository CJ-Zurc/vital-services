import test from 'node:test';
import assert from 'node:assert/strict';
import type {Pool,PoolClient} from 'pg';
import {randomUUID} from 'node:crypto';
import {symptomFacts,captureSymptomEvidence,finalizeBackgroundEvidence} from '../src/eda/modules/intelligence/symptom-evidence.js';
import {discloseSymptoms,symptomCsv,symptomReport,symptomRange,type RawSymptomReport} from '../src/eda/modules/intelligence/symptom-report.js';
import {intakeCrypto} from '../src/eda/modules/intelligence/crypto.js';
import type {Concept} from '../src/eda/modules/intelligence/contracts.js';
const c:Concept={id:'head',name:'Headache',method:'nlp',assertion:'present',field:'chiefComplaint'};
const environment={VITAL_AI_ENCRYPTION_KEYS:JSON.stringify({1:Buffer.alloc(32,6).toString('base64')}),VITAL_AI_ACTIVE_KEY_VERSION:'1'};
const raw=():RawSymptomReport=>({totals:{submissions:20,analyzed:20,failed:0,noMatch:0,comparable:20,corrected:5,legacy:0,pending:0,skipped:0,unavailable:0},series:[{date:'2026-12-01',submissions:20,analyzed:20}],facts:[{id:'head',name:'Headache',action:'recognized',count:20},{id:'head',name:'Headache',action:'change',count:5}],versions:[{model:'test'}]});
test('symptom evidence separates text recognition from selected concepts and final review differences',()=>{
 const original=[c,c,{...c,id:'selected',method:'selected' as const},{...c,id:'denied',assertion:'denied' as const}];
 const unchanged=symptomFacts(original,original);assert.equal(unchanged.recognizedCount,1);assert.equal(unchanged.corrected,false);
 const final=[{...c,assertion:'denied' as const},{...c,id:'selected',method:'selected' as const},{...c,id:'added',method:'corrected' as const}];
 assert.deepEqual(symptomFacts(original,final).facts.filter(f=>f.action!=='recognized').map(f=>[f.conceptId,f.action]).sort(),[['added','addition'],['denied','removal'],['head','change']]);
 assert.equal(symptomFacts([],[]).recognizedCount,0);assert.equal(symptomFacts([{...c,method:'selected'}],null).recognizedCount,0);
 assert.equal(symptomFacts([c,{...c,assertion:'denied'}],[{...c,assertion:'denied'},c,c]).corrected,false);
});
test('symptom disclosure publishes exact submission counts and protects small clinical complements',()=>{
 const good=discloseSymptoms(raw());assert.equal(good.coverage,1);assert.equal(good.correctionRate,.25);assert.equal(good.totals.failed,0);
 const rare=raw();rare.totals.noMatch=1;rare.facts.push({id:'rare',name:'Rare symptom',action:'recognized',count:1});
 const result=discloseSymptoms(rare);assert.equal(result.totals.noMatch,null);assert.equal(result.totals.analyzed,null);assert.equal(result.coverage,null);assert.equal(result.series[0].analyzed,null);assert.equal(result.totals.failed,0);assert.equal(result.hiddenCategories,true);assert.equal(result.recognized.some(r=>r.id==='rare'),false);
 const bucket=raw();bucket.series=[{date:'2026-12-01',submissions:4,analyzed:4},{date:'2026-12-02',submissions:16,analyzed:16}];const disclosed=discloseSymptoms(bucket);
 assert.equal(disclosed.totals.submissions,20);
 assert.deepEqual(disclosed.series.map(row=>[row.submissions,row.analyzed]),[[4,null],[16,null]]);
 for (let count=0;count<=5;count++) {
   const example=raw();
   example.totals={submissions:count,analyzed:0,failed:0,noMatch:0,comparable:0,corrected:0,legacy:count,pending:0,skipped:0,unavailable:0};
   example.series=[{date:'2026-12-01',submissions:count,analyzed:0}];
   const report=discloseSymptoms(example);
   assert.equal(report.totals.submissions,count);
   assert.equal(report.series[0]!.submissions,count);
   if (count>0&&count<5) assert.equal(report.totals.legacy,null);
 }
});
test('symptom report aggregates on one readonly snapshot and CSV uses the same disclosure',async()=>{
 const calls:string[]=[];const data=raw();data.facts[0].name='=HYPERLINK("unsafe")';
 const db={query:async(sql:string)=>{calls.push(sql);return{rows:sql.includes('AS "noMatch"')?[{date:'2026-12-01',...data.totals}]:sql.includes('GREATEST($1::date')?data.series:sql.includes('FROM ai_symptom_facts')?data.facts:sql.includes('SELECT DISTINCT')?[{modelVersions:{model:'test'}}]:[]};},release(){}};
 const pool={connect:async()=>db} as unknown as Pool;
 const report=await symptomReport(pool,{from:'2026-12-01',to:'2026-12-01',interval:'weekly',view:'recognition'});
 assert.equal(report.totals.analyzed,20);assert.ok(calls[0].includes('REPEATABLE READ READ ONLY'));assert.ok(calls.some(s=>s.includes("date_trunc('week'")));assert.equal(calls.at(-1),'COMMIT');
 const csv=symptomCsv(report);assert.match(csv,/'=HYPERLINK/);
 const small = {...report,series:[{date:'2026-12-01',submissions:3,analyzed:null}]};
 assert.match(symptomCsv(small),/"Trend","2026-12-01","3","Hidden for Privacy"/);assert.doesNotMatch(csv,/Correction rate|Additions|Removals|Status changes/);assert.equal(report.contractVersion,2);assert.doesNotMatch(csv,/patientId|appointmentId|chiefComplaint/);
 assert.equal(symptomRange.safeParse({from:'2026-12-03',to:'2026-12-01'}).success,false);
 assert.equal(symptomRange.safeParse({from:'2025-01-01',to:'2026-12-01'}).success,false);
});
test('booking evidence encrypts pinned originals and never substitutes a later analysis',async()=>{
 const id=randomUUID(),draftId=randomUUID(),runId=randomUUID(),crypto=intakeCrypto(environment),original={concepts:[c],versions:{normalization:'symptom-normalization-v2',model:'original'},candidates:[],flags:[]};
 const writes:{sql:string;args:unknown[]}[]=[];
 const db={query:async(sql:string,args:unknown[])=>{writes.push({sql,args});return{rows:sql.startsWith('SELECT')?[{id:runId,protectedAnalysis:crypto.encrypt(original,runId)}]:[],rowCount:1};}} as unknown as PoolClient;
 await captureSymptomEvidence(db,id,{id:draftId,version:2,confirmedRunId:runId,confirmedOutcome:'succeeded'},[{...c,assertion:'denied'}],environment);
 const evidence=writes.find(w=>w.sql.startsWith('INSERT INTO ai_symptom_evidence'))!;assert.doesNotMatch(String(evidence.args[1]),/Headache|original/);
 const saved=crypto.decrypt(JSON.parse(String(evidence.args[1])),id) as {originalAnalysis:unknown;finalReviewedList:Concept[]};assert.deepEqual(saved.originalAnalysis,original);assert.equal(saved.finalReviewedList[0].assertion,'denied');assert.equal(evidence.args[3],true);assert.equal(evidence.args[4],true);
 writes.length=0;await captureSymptomEvidence(db,id,{id:draftId,version:2,confirmedRunId:runId,confirmedOutcome:'pending'},[],environment);assert.equal(writes.some(w=>w.sql.startsWith('SELECT')),false);assert.equal(writes[0].args[3],false);
 const missing={query:async()=>({rows:[]})} as unknown as PoolClient;await assert.rejects(captureSymptomEvidence(missing,id,{id:draftId,version:2,confirmedRunId:runId,confirmedOutcome:'succeeded'},[],environment),{code:'AI_ANALYSIS_RUN_CHANGED'});
});

test('background originals finalize once without patient review and preserve legacy evidence',async()=>{
 const id=randomUUID(),crypto=intakeCrypto(environment),writes:{sql:string;args:unknown[]}[]=[];
 let row={outcome:'pending',reviewStatus:'not_patient_reviewed',originalRunId:'run',protectedEvidence:crypto.encrypt({schemaVersion:2,reviewStatus:'not_patient_reviewed'},id)};
 const db={query:async(sql:string,args:unknown[])=>{if(sql.startsWith('SELECT'))return{rows:[row]};writes.push({sql,args});if(sql.startsWith('UPDATE'))row={...row,outcome:String(args[2]),protectedEvidence:JSON.parse(String(args[1]))};return{rows:[],rowCount:1};}} as unknown as PoolClient;
 const original={concepts:[c,c],versions:{normalization:'symptom-normalization-v2',model:'original'},candidates:[],flags:[]};
 await finalizeBackgroundEvidence(db,id,'run',original,'succeeded',environment);
 const saved=crypto.decrypt(row.protectedEvidence,id) as {reviewStatus:string;finalReviewedList:unknown;originalAnalysis:unknown};
 assert.equal(saved.reviewStatus,'not_patient_reviewed');assert.equal(saved.finalReviewedList,null);assert.deepEqual(saved.originalAnalysis,original);
 assert.equal(writes.filter(w=>w.sql.startsWith('INSERT INTO ai_symptom_facts')).length,1);
 const count=writes.length;await finalizeBackgroundEvidence(db,id,'another',null,'failed',environment);assert.equal(writes.length,count);
 row={outcome:'pending',reviewStatus:'historical',originalRunId:'run',protectedEvidence:crypto.encrypt({schemaVersion:1},id)};await finalizeBackgroundEvidence(db,id,'legacy',original,'succeeded',environment);assert.equal(writes.length,count);
});
