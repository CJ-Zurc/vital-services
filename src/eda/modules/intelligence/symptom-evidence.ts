import type {PoolClient} from 'pg';
import {analysisSchema,type Analysis,type Concept} from './contracts.js';
import {intakeCrypto} from './crypto.js';
import {DomainError} from '../../contracts/actor.js';
export type AnalysisOutcome='succeeded'|'failed'|'pending'|'skipped'|'unavailable';
export function symptomFacts(original:Concept[],reviewed:Concept[]|null){
 const recognized=new Map(original.filter(c=>c.method==='nlp'&&c.assertion==='present').map(c=>[c.id,c.name]));
 const group=(list:Concept[])=>{const map=new Map<string,{name:string;assertions:Set<string>}>();for(const c of list){const row=map.get(c.id)??{name:c.name,assertions:new Set<string>()};row.assertions.add(c.assertion);map.set(c.id,row);}return map;};
 const before=group(original),after=reviewed===null?null:group(reviewed);
 const facts=[...recognized].map(([conceptId,name])=>({conceptId,name,action:'recognized'}));
 if(after)for(const conceptId of new Set([...before.keys(),...after.keys()])){
  const a=before.get(conceptId),b=after.get(conceptId);const action=!a?'addition':!b?'removal':JSON.stringify([...a.assertions].sort())!==JSON.stringify([...b.assertions].sort())?'change':null;
  if(action)facts.push({conceptId,name:(b??a)!.name,action});
 }
 return{facts,recognizedCount:recognized.size,corrected:facts.some(f=>f.action!=='recognized')};
}
export async function captureSymptomEvidence(db:PoolClient,id:string,draft:{id:string;version:number;confirmedRunId?:string|null;confirmedOutcome?:string|null},reviewed:Concept[]|null,environment:NodeJS.ProcessEnv){
 const crypto=intakeCrypto(environment);let original:Analysis|null=null;
 const outcome=(draft.confirmedOutcome??'unavailable') as AnalysisOutcome;
 if(outcome==='succeeded'){
  const run=(await db.query('SELECT * FROM ai_analysis_runs WHERE id=$1 AND "draftId"=$2 AND "intakeVersion"=$3 AND outcome=\'succeeded\'',[draft.confirmedRunId,draft.id,draft.version])).rows[0];
  if(!run)throw new DomainError(409,'AI_ANALYSIS_RUN_CHANGED','Refresh the symptom review before booking.');
  original=analysisSchema.parse(crypto.decrypt(run.protectedAnalysis,run.id));
 }
 const comparable=original!==null&&reviewed!==null;
 const summary=symptomFacts(original?.concepts??[],comparable?reviewed:null);
 const evidence={schemaVersion:1,intakeVersion:draft.version,analysisRunId:draft.confirmedRunId??null,outcome,originalAnalysis:original,originalReviewList:original?.concepts??null,finalReviewedList:reviewed};
 await db.query('INSERT INTO ai_symptom_evidence("submissionId","protectedEvidence",outcome,comparable,corrected,"recognizedCount","modelVersions") VALUES($1,$2,$3,$4,$5,$6,$7)',[id,JSON.stringify(crypto.encrypt(evidence,id)),outcome,comparable,summary.corrected,summary.recognizedCount,JSON.stringify(original?.versions??{})]);
 for(const fact of summary.facts)await db.query('INSERT INTO ai_symptom_facts("submissionId","conceptId",name,action) VALUES($1,$2,$3,$4)',[id,fact.conceptId,fact.name,fact.action]);
}

// Finalize only the pending original background evidence, once. Legacy reviews and
// completed originals are never replaced by retries or later reprocessing.
export async function finalizeBackgroundEvidence(db:PoolClient,id:string,runId:string,original:Analysis|null,outcome:'succeeded'|'failed',environment:NodeJS.ProcessEnv=process.env){
 const row=(await db.query('SELECT * FROM ai_symptom_evidence WHERE "submissionId"=$1 FOR UPDATE',[id])).rows[0];
 if(!row||row.outcome!=='pending'||row.reviewStatus!=='not_patient_reviewed'||row.originalRunId!==runId)return;
 const crypto=intakeCrypto(environment),pending=crypto.decrypt(row.protectedEvidence,id) as {schemaVersion?:number;reviewStatus?:string;intakeVersion?:number;originalIntake?:unknown;sourceHash?:string};
 if(pending.schemaVersion!==2||pending.reviewStatus!=='not_patient_reviewed')return;
 const summary=symptomFacts(original?.concepts??[],null);
 const evidence={schemaVersion:2,reviewStatus:'not_patient_reviewed',intakeVersion:pending.intakeVersion??0,originalIntake:pending.originalIntake,sourceHash:pending.sourceHash,analysisRunId:runId,outcome,originalAnalysis:original,originalReviewList:original?.concepts??null,finalReviewedList:null};
 await db.query('UPDATE ai_symptom_evidence SET "protectedEvidence"=$2,outcome=$3,"recognizedCount"=$4,"modelVersions"=$5 WHERE "submissionId"=$1',[id,JSON.stringify(crypto.encrypt(evidence,id)),outcome,summary.recognizedCount,JSON.stringify(original?.versions??{})]);
 for(const f of summary.facts)await db.query('INSERT INTO ai_symptom_facts("submissionId","conceptId",name,action) VALUES($1,$2,$3,$4)',[id,f.conceptId,f.name,f.action]);
}
