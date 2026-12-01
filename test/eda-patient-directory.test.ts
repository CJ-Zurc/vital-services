import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import type {Pool} from 'pg';
import {createPatientDirectoryWorker,directoryGeneration} from '../src/eda/modules/profile/patient-directory.js';

function fixture(){
 let generation:string|null=null,version='1',now=Date.parse('2026-11-22T00:00:00Z');
 const doctors=Array.from({length:205},()=>({patientId:randomUUID(),authId:randomUUID()})).sort((a,b)=>a.patientId.localeCompare(b.patientId));
 const staged=new Map<string,unknown[]>(),calls:{sql:string;args:unknown[]}[]=[],batches:number[]=[];
 let fail=false,rollover=false,refreshedAt:Date|null=null,publishedVersion='0',locked=true;
 const tx={query:async(sql:string,args:unknown[]=[])=>{calls.push({sql,args});
  if(sql.includes('pg_try_advisory_lock'))return{rows:[{locked}]};
  if(sql.startsWith('SELECT generation'))return{rows:[{generation}]};
  if(sql.startsWith('SELECT * FROM patient_directory_state'))return{rows:[{requestedVersion:version,publishedVersion,refreshedAt}]};
  if(sql.startsWith('SELECT d.'))return{rows:doctors.filter(d=>d.patientId>String(args[0])).slice(0,100)};
  if(sql.startsWith('INSERT INTO patient_directory_entries')){const key=String(args[0]);staged.set(key,[...(staged.get(key)??[]),args[1]]);}
  if(sql.startsWith('UPDATE patient_directory_state')){if(rollover)return{rowCount:0,rows:[]};generation=String(args[0]);publishedVersion=String(args[1]);refreshedAt=args[2] as Date;return{rowCount:1,rows:[{id:1}]};}
  return{rowCount:1,rows:[]};},release(){}};
 const pool={...tx,connect:async()=>tx} as unknown as Pool;
 const lookup=async(ids:string[])=>{batches.push(ids.length);if(fail)throw Error('Auth unavailable');return new Map(ids.map(id=>[id,{name:'Patient Name',email:'doctor@example.test'}]));};
 return{pool,calls,batches,staged,tick:createPatientDirectoryWorker(pool,lookup,()=>now),generation:()=>generation,fail:()=>{fail=true;},advance:()=>{now+=300001;},rollover:()=>{rollover=true;},unlock:()=>{locked=false;}};
}

test('directory starts unavailable, refreshes in bounded batches and retains published data on Auth failure',async()=>{
 const f=fixture();await assert.rejects(directoryGeneration(f.pool),{code:'PATIENT_DIRECTORY_INITIALIZING'});await f.tick();
 assert.deepEqual(f.batches,[100,100,5]);assert.ok(f.calls.filter(c=>c.sql.startsWith('INSERT INTO patient_directory_entries')).every(c=>c.args.length===4));const first=await directoryGeneration(f.pool);assert.equal(f.staged.get(first)!.length,205);
 await f.tick();assert.deepEqual(f.batches,[100,100,5]);
 f.fail();f.advance();const before=console.error;console.error=()=>{};try{await f.tick();}finally{console.error=before;}
 assert.equal(await directoryGeneration(f.pool),first);assert(f.calls.some(c=>c.sql.includes('generation IS DISTINCT FROM')));
});
test('directory never publishes a competing or superseded build',async()=>{
 const f=fixture();f.rollover();await f.tick();assert.equal(f.generation(),null);
 const g=fixture();g.unlock();await g.tick();assert.equal(g.batches.length,0);
});
