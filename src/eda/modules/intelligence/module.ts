import {symptomReport,symptomCsv} from './symptom-report.js';
import {reportingBucket} from "./reporting-buckets.js";
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Pool,PoolClient } from 'pg';
import { z } from 'zod';
import { DomainError,requireScope,type Actor } from '../../contracts/actor.js';
import { hasCurrentNormalization,confirmationSchema,intakePayloadSchema,intelligenceEnabled,patientIntelligenceEnabled,sessionSchema,type Concept } from './contracts.js';
import { intakeCrypto } from './crypto.js';
import { intakeBrief } from './summary.js';
export const hash=(x:unknown)=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fail=(status:number,code:string):never=>{throw new DomainError(status,code,'The intake operation could not be completed.');};
const draftInput=z.object({chiefComplaint:z.string().max(2000).nullable().optional(),primarySymptom:z.object({id:z.string().max(96).nullable(),name:z.string().max(200)}).strict(),opqrst:z.record(z.string(),z.unknown())}).strict();
type Draft={analysisRunId?:string|null;confirmedRunId?:string|null;confirmedOutcome?:string|null;id:string;version:number;payload:unknown;analysis:unknown;confirmation:unknown;expiresAt:Date;confirmedAt:Date|null;ageYears:number|null;sandbox:boolean};
export type IntelligenceModule=ReturnType<typeof createIntelligence>;
export function createIntelligence(pool:Pool,environment:NodeJS.ProcessEnv=process.env){
  const crypto=intakeCrypto(environment);
  async function authority(actor:Actor,action:string,sandbox=false){
    if(!intelligenceEnabled(environment))fail(503,'AI_DISABLED');
    requireScope(actor,'ai.'+action,actor.authId);
    if(sandbox){if(environment.VITAL_AI_SANDBOX_ENABLED!=='true'||!['doctor','admin'].includes(actor.role))fail(403,'AI_SANDBOX_DENIED');}
    else if(actor.role!=='patient'||!patientIntelligenceEnabled(environment))fail(403,'AI_PATIENT_DISABLED');
    const table=actor.role==='admin'?'vital_admins':actor.role==='doctor'?'vital_doctors':'vital_patients';
    if(!(await pool.query(`SELECT 1 FROM ${table} WHERE "authId"=$1`,[actor.authId])).rowCount)fail(403,'AI_MEMBERSHIP_REQUIRED');
  }
  function session(raw:unknown){const s=sessionSchema.parse(raw);if(Date.parse(s.expiresAt)<=Date.now()||Date.parse(s.expiresAt)>Date.now()+86400000)fail(401,'AI_SESSION_EXPIRED');return s;}
  async function draft(db:Pool|PoolClient,actor:Actor,binding:string,lock=false){
    const row=(await db.query<Draft>('SELECT * FROM ai_intake_drafts WHERE "patientAuthId"=$1 AND "sessionBinding"=$2 AND "expiresAt">NOW()'+(lock?' FOR UPDATE':''),[actor.authId,binding])).rows[0];
    if(!row)throw new DomainError(404,'AI_DRAFT_NOT_FOUND','Draft not found.');return row;
  }
  function view(row:Draft){const analysis=row.analysis?crypto.decrypt(row.analysis,row.id):null;return{id:row.id,version:row.version,payload:crypto.decrypt(row.payload,row.id),
    analysis:row.analysisRunId&&hasCurrentNormalization(analysis)?analysis:null,analysisRunId:row.analysisRunId??null,reanalysisRequired:Boolean(analysis&&(!row.analysisRunId||!hasCurrentNormalization(analysis))),confirmation:row.confirmation?crypto.decrypt(row.confirmation,row.id):null,
    confirmationHash:row.confirmation&&row.confirmedOutcome?hash({concepts:crypto.decrypt(row.confirmation,row.id),runId:row.confirmedRunId??null,outcome:row.confirmedOutcome}):null,confirmedAt:row.confirmedAt,expiresAt:row.expiresAt,...(row.sandbox?{syntheticAge:row.ageYears}:{})};}
  async function transaction<T>(fn:(db:PoolClient)=>Promise<T>){const db=await pool.connect();try{await db.query('BEGIN');const result=await fn(db);await db.query('COMMIT');return result;}catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}}
  return{
    async execute(actor:Actor,action:string,raw:unknown){
      if(action==='intakes/recommendations')fail(410,'AI_RECOMMENDATIONS_RETIRED');
      const input=z.record(z.string(),z.unknown()).parse(raw);const sandbox=input.sandbox===true;
      if(action.startsWith('admin/')){
        requireScope(actor,'ai.admin',actor.authId);
        if(!intelligenceEnabled(environment)||actor.role!=='admin'||!(await pool.query('SELECT 1 FROM vital_admins WHERE "authId"=$1',[actor.authId])).rowCount)fail(403,'AI_ADMIN_DENIED');
        if(environment.VITAL_AI_ANALYTICS_ENABLED!=='true')fail(503,'AI_ANALYTICS_DISABLED');
        if(action==='admin/symptoms'||action==='admin/symptoms/export'){const report=await symptomReport(pool,input);return action.endsWith('/export')?{csv:symptomCsv(report),filename:'symptom-recognition-'+report.range.from+'-'+report.range.to+'.csv'}:report;}
        if(action==='admin/dashboard')return dashboard(pool,input);
        if(action==='admin/patterns')return patterns(pool);
        if(action==='admin/refresh'){await pool.query("UPDATE ai_jobs SET status='pending',attempts=0,\"availableAt\"=NOW() WHERE kind='submission' AND status='failed' AND \"resourceId\" IN (SELECT id::text FROM ai_submissions WHERE \"expiresAt\">NOW())");await pool.query("INSERT INTO ai_jobs(id,kind,\"resourceId\",\"sourceVersion\") VALUES($1,'clusters','refresh',$2) ON CONFLICT DO NOTHING",[randomUUID(),Math.floor(Date.now()/60000)]);return{status:'queued'};}
        if(action==='admin/clusters/label')fail(410,'AI_CLUSTER_LABEL_RETIRED');
        fail(404,'AI_ACTION_UNKNOWN');
      }
      if(action==='brief/read'||action==='brief/approve'){
        const {appointmentId}=z.object({appointmentId:z.uuid()}).passthrough().parse(raw);
        requireScope(actor,'ai.brief',appointmentId);
        if(actor.role!=='doctor')fail(403,'AI_BRIEF_DENIED');
        const a=(await pool.query('SELECT a.id FROM appointments a JOIN vital_doctors d ON d."userId"=a."doctorId" JOIN vital_users u ON u.id=d."userId" AND u."authId"=d."authId" AND u.role=\'doctor\' WHERE a.id=$1 AND d."authId"=$2',[appointmentId,actor.authId])).rows[0];
        if(!a)fail(403,'AI_BRIEF_DENIED');
        fail(410,'APPOINTMENT_INTAKE_BRIEF_RETIRED');
      }
      if(action==='intakes/lease'){
        requireScope(actor,'ai.intakes/lease',actor.authId);const lease=session(input.session);
        await pool.query('UPDATE ai_intake_drafts SET "expiresAt"=$3 WHERE "patientAuthId"=$1 AND "sessionBinding"=$2 AND "expiresAt">NOW()',[actor.authId,lease.binding,lease.expiresAt]);return{renewed:true};
      }
      if(action==='intakes/delete'){
        requireScope(actor,'ai.intakes/delete',actor.authId);const binding=sessionSchema.parse(input.session).binding;
        return transaction(async db=>{await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[actor.authId+':'+binding]);
          await db.query('INSERT INTO ai_intake_sessions("patientAuthId","sessionBinding","expiresAt") VALUES($1,$2,NOW()+INTERVAL \'24 hours\') ON CONFLICT("patientAuthId","sessionBinding") DO UPDATE SET "expiresAt"=EXCLUDED."expiresAt"',[actor.authId,binding]);
          await db.query('DELETE FROM ai_intake_drafts WHERE "patientAuthId"=$1 AND "sessionBinding"=$2',[actor.authId,binding]);return{deleted:true};});
      }
      await authority(actor,action,sandbox);
      if(!sandbox&&['intakes/analyze','intakes/status','intakes/confirm'].includes(action))fail(410,'AI_PATIENT_REVIEW_RETIRED');
      if(action==='catalog'){
        const q=z.string().max(100).parse(input.query??'').toLowerCase();
        const catalog=z.array(z.object({id:z.string(),name:z.string()})).parse(JSON.parse(readFileSync(environment.VITAL_AI_CATALOG_FILE??'/app/assets/ai/symptoms.json','utf8')));
        return{items:catalog.filter(c=>Boolean(c.id.trim()&&c.name.trim())&&(!q||c.name.toLowerCase().includes(q))).slice(0,40)};
      }
      const s=session(input.session);
      if(action==='intakes/delete'){await pool.query('DELETE FROM ai_intake_drafts WHERE "patientAuthId"=$1 AND "sessionBinding"=$2',[actor.authId,s.binding]);return{deleted:true};}
      if(action==='intakes/read'){const row=await draft(pool,actor,s.binding);return view(row);}
      if(action==='intakes/save'){
        const v=z.object({session:sessionSchema,sandbox:z.boolean().optional(),expectedVersion:z.number().int().nonnegative().nullable(),payload:draftInput,ageYears:z.number().int().min(0).max(150).nullable()}).strict().parse(input);
        return transaction(async db=>{
          await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[actor.authId+':'+s.binding]);
          if((await db.query('SELECT 1 FROM ai_intake_sessions WHERE "patientAuthId"=$1 AND "sessionBinding"=$2 AND "expiresAt">NOW()',[actor.authId,s.binding])).rowCount)fail(401,'AI_SESSION_REVOKED');
          await db.query('DELETE FROM ai_intake_drafts WHERE "patientAuthId"=$1 AND "sessionBinding"=$2 AND "expiresAt"<=NOW()',[actor.authId,s.binding]);
          const row=(await db.query<Draft>('SELECT * FROM ai_intake_drafts WHERE "patientAuthId"=$1 AND "sessionBinding"=$2 FOR UPDATE',[actor.authId,s.binding])).rows[0];
          if(row&&row.version!==v.expectedVersion||!row&&v.expectedVersion!==null)fail(409,'AI_DRAFT_VERSION_CHANGED');
          const id=row?.id??randomUUID(),version=row?row.version+1:0;
          await db.query('INSERT INTO ai_intake_drafts(id,"patientAuthId","sessionBinding",payload,"expiresAt",version,"ageYears",sandbox) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT("patientAuthId","sessionBinding") DO UPDATE SET payload=EXCLUDED.payload,version=EXCLUDED.version,"expiresAt"=EXCLUDED."expiresAt","ageYears"=EXCLUDED."ageYears",analysis=NULL,"analysisRunId"=NULL,"confirmedRunId"=NULL,"confirmedOutcome"=NULL,confirmation=NULL,"confirmedAt"=NULL,"updatedAt"=NOW()',
            [id,actor.authId,s.binding,JSON.stringify(crypto.encrypt(v.payload,id)),s.expiresAt,version,v.ageYears,sandbox]);
          return view(await draft(db,actor,s.binding));
        });
      }
      if(action==='intakes/analyze')return transaction(async db=>{
        const row=await draft(db,actor,s.binding,true);if(row.version!==input.expectedVersion)fail(409,'AI_DRAFT_VERSION_CHANGED');intakePayloadSchema.parse(crypto.decrypt(row.payload,row.id));
        const existing=(await db.query('SELECT id,status FROM ai_jobs WHERE kind=\'interactive\' AND "resourceId"=$1 AND "sourceVersion"=$2',[row.id,row.version])).rows[0];
        if(existing&&['pending','running'].includes(existing.status)&&row.analysisRunId)return{jobId:existing.id,status:existing.status,draftVersion:row.version,analysisRunId:row.analysisRunId};
        const runId=randomUUID();
        await db.query('INSERT INTO ai_analysis_runs(id,"draftId","intakeVersion") VALUES($1,$2,$3)',[runId,row.id,row.version]);
        const job=(await db.query(`INSERT INTO ai_jobs(id,kind,"resourceId","sourceVersion","analysisRunId") VALUES($1,'interactive',$2,$3,$4)
          ON CONFLICT(kind,"resourceId","sourceVersion") DO UPDATE SET attempts=0,"availableAt"=NOW(),"createdAt"=NOW(),"completedAt"=NULL,"errorCode"=NULL,"leaseOwner"=NULL,"leaseUntil"=NULL,status='pending',"analysisRunId"=EXCLUDED."analysisRunId" RETURNING id,status`,[randomUUID(),row.id,row.version,runId])).rows[0];
        await db.query('UPDATE ai_intake_drafts SET analysis=NULL,"analysisRunId"=$2,confirmation=NULL,"confirmedAt"=NULL,"confirmedRunId"=NULL,"confirmedOutcome"=NULL WHERE id=$1',[row.id,runId]);
        return{jobId:job.id,status:job.status,draftVersion:row.version,analysisRunId:runId};
      });
      if(action==='intakes/status'){
        const row=await draft(pool,actor,s.binding);const job=(await pool.query('SELECT id,status,"errorCode","createdAt" FROM ai_jobs WHERE kind=\'interactive\' AND "resourceId"=$1 AND "sourceVersion"=$2',[row.id,row.version])).rows[0];
        return{...view(row),job:job??null,manualContinuation:job&&Date.now()-new Date(job.createdAt).getTime()>60000};
      }
      if(action==='intakes/confirm')return transaction(async db=>{
        const v=confirmationSchema.parse({expectedVersion:input.expectedVersion,concepts:input.concepts,analysisRunId:input.analysisRunId,manualContinuation:input.manualContinuation}),row=await draft(db,actor,s.binding,true);
        if(row.version!==v.expectedVersion)fail(409,'AI_DRAFT_VERSION_CHANGED');const payload=intakePayloadSchema.parse(crypto.decrypt(row.payload,row.id));
        if(v.analysisRunId!==(row.analysisRunId??null))fail(409,'AI_ANALYSIS_RUN_CHANGED');
        const run=v.analysisRunId?(await db.query('SELECT outcome FROM ai_analysis_runs WHERE id=$1 AND "draftId"=$2 AND "intakeVersion"=$3',[v.analysisRunId,row.id,row.version])).rows[0]:null;
        if(!v.manualContinuation&&run?.outcome!=='succeeded'||v.manualContinuation&&run?.outcome==='succeeded')fail(409,'AI_ANALYSIS_RUN_CHANGED');
        const outcome=v.manualContinuation?(run?.outcome??'skipped'):'succeeded';
        // Corrections select catalog concepts; arbitrary IDs cannot become normalized symptoms.
        const catalog=z.array(z.object({id:z.string(),name:z.string()})).parse(JSON.parse(readFileSync(environment.VITAL_AI_CATALOG_FILE??'/app/assets/ai/symptoms.json','utf8')));
        for(const c of v.concepts)if(!catalog.some(x=>x.id===c.id&&x.name===c.name))fail(400,'AI_CONCEPT_INVALID');
        await db.query('UPDATE ai_intake_drafts SET confirmation=$2,"confirmedAt"=NOW(),"expiresAt"=$3,"confirmedRunId"=$4,"confirmedOutcome"=$5 WHERE id=$1',[row.id,JSON.stringify(crypto.encrypt(v.concepts,row.id)),s.expiresAt,v.analysisRunId,outcome]);
        return{...view(await draft(db,actor,s.binding)),brief:intakeBrief(payload,v.concepts)};
      });
      fail(404,'AI_ACTION_UNKNOWN');
    },
    pool,crypto,environment,
  };
}

export const safeCount=(n:number)=>n>0&&n<5?null:n;
export async function dashboard(pool:Pool,input:Record<string,unknown>){
  const today=new Date().toISOString().slice(0,10),start=z.iso.date().parse(input.from??new Date(Date.now()-29*86400000).toISOString().slice(0,10)),end=z.iso.date().parse(input.to??today);
  if(start>end||(Date.parse(end)-Date.parse(start))/86400000>365)fail(400,'AI_RANGE_INVALID');
  const rows=(await pool.query('SELECT "reportDate"::text AS date,status,features FROM ai_submissions WHERE "reportDate" BETWEEN $1 AND $2 AND "expiresAt">NOW() AND NOT synthetic',[start,end])).rows;
  const symptoms=new Map<string,{id:string;name:string;count:number}>(),days=new Map<string,{submissions:number;analyzed:number}>();let analyzed=0,failed=0,noPositive=0;
  for(const r of rows){const d=days.get(r.date)??{submissions:0,analyzed:0};d.submissions++;days.set(r.date,d);if(r.status==='failed')failed++;if(r.status!=='completed')continue;analyzed++;d.analyzed++;
    const list=r.features?.symptoms??[];if(!list.length)noPositive++;for(const c of list){const item=symptoms.get(c.id)??{id:c.id,name:c.name,count:0};item.count++;symptoms.set(c.id,item);}}
  for(let time=Date.parse(start+'T00:00:00Z');time<=Date.parse(end+'T00:00:00Z');time+=86400000){const date=new Date(time).toISOString().slice(0,10);if(!days.has(date))days.set(date,{submissions:0,analyzed:0});}
  const interval=z.enum(['daily','weekly','monthly']).parse(input.interval??'daily');
  const buckets=new Map<string,{submissions:number;analyzed:number}>();
  for(const [date,value] of [...days].sort(([a],[b])=>a.localeCompare(b))){
   const key=reportingBucket(date,interval,start),bucket=buckets.get(key)??{submissions:0,analyzed:0};
   bucket.submissions+=value.submissions;bucket.analyzed+=value.analyzed;buckets.set(key,bucket);
  }
  const denominator=safeCount(analyzed);
  return{contractVersion:2,interval,series:[...buckets].map(([date,d])=>({date,submissions:safeCount(d.submissions),analyzed:safeCount(d.analyzed)})),range:{from:start,to:end},population:'reported booking complaints; latest reviewed information',suppressionThreshold:5,
    totals:{submissions:safeCount(rows.length),analyzed:denominator,failed:safeCount(failed),noPositive:safeCount(noPositive),coverage:denominator!==null&&safeCount(rows.length)!==null&&rows.length?analyzed/rows.length:null},
    symptoms:[...symptoms.values()].sort((a,b)=>b.count-a.count||a.id.localeCompare(b.id)).map(c=>({...c,count:safeCount(c.count),percentage:safeCount(c.count)!==null&&denominator?c.count/denominator:null})),
    daily:[...days].sort(([a],[b])=>a.localeCompare(b)).map(([date,d])=>({date,submissions:safeCount(d.submissions),analyzed:safeCount(d.analyzed)})),
    clusters:null};
}

export function patternSnapshot(cluster:{id:string;createdAt:Date|string;payload:{cohorts:{cohort:string;status:string;count:number;noise:number}[];clusters:{id:string;count:number;suggestedLabel:string}[]}}){
 const cohorts=cluster.payload.cohorts.map(c=>{
  const groups=cluster.payload.clusters.filter(g=>g.id.startsWith(c.cohort+'-'));
  const grouped=groups.reduce((n,g)=>n+g.count,0),hiddenGroup=groups.some(g=>safeCount(g.count)===null);
  return{cohort:c.cohort,status:c.status,count:safeCount(c.noise)===null||hiddenGroup?null:safeCount(c.count),noise:safeCount(c.noise),
   groups:groups.sort((a,b)=>b.count-a.count||a.id.localeCompare(b.id)).map(g=>({id:g.id,label:safeCount(g.count)===null?null:g.suggestedLabel,count:safeCount(g.count),percentage:hiddenGroup||!grouped?null:g.count/grouped}))};
 });
 return{version:cluster.id,generatedAt:new Date(cluster.createdAt).toISOString(),windowDays:90,capPerCohort:2000,cohorts};
}
export async function patterns(pool:Pool){
 const cluster=(await pool.query('SELECT id,payload,"createdAt" FROM ai_cluster_versions WHERE "expiresAt">NOW() ORDER BY "createdAt" DESC,id DESC LIMIT 1')).rows[0];
 return{contractVersion:2,snapshot:cluster?patternSnapshot(cluster):null};
}
