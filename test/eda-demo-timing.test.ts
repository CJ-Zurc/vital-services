import test from 'node:test';
import assert from 'node:assert/strict';
import {appointmentTiming,timeRules,normalMinutes} from '../src/eda/modules/appointment/timing-policy.js';
test('demo timing preserves normal defaults and rejects production activation',()=>{
 const normal=appointmentTiming({APP_ENV:'production',VITAL_DEMO_CODE_WINDOW_ENABLED:'false'});assert.equal(normal.demo,false);assert.ok(Object.values(normal.enabled).every(Boolean));assert.deepEqual(normal.minutes,normalMinutes);
 assert.throws(()=>appointmentTiming({APP_ENV:'production',VITAL_APPOINTMENT_DEMO_ENABLED:'true'}),/FORBIDDEN/);
 assert.throws(()=>appointmentTiming({VITAL_APPOINTMENT_DEMO_ENABLED:'true'}),/FORBIDDEN/);
});
test('each demo timing switch is independent and bounded settings reject malformed input',()=>{
 for(const rule of timeRules){const p=appointmentTiming({APP_ENV:'staging',VITAL_APPOINTMENT_DEMO_ENABLED:'true',['VITAL_DEMO_'+rule+'_ENABLED']:'false'});assert.equal(p.enabled[rule],false);assert.equal(Object.values(p.enabled).filter(x=>!x).length,1);}
 for(const key of Object.keys(normalMinutes))for(const raw of ['-1','NaN','1.5','9999999'])assert.throws(()=>appointmentTiming({APP_ENV:'staging',VITAL_APPOINTMENT_DEMO_ENABLED:'true',['VITAL_DEMO_'+key+'_MINUTES']:raw}),/INVALID/);
 for(const rule of timeRules)assert.throws(()=>appointmentTiming({APP_ENV:'staging',VITAL_APPOINTMENT_DEMO_ENABLED:'true',['VITAL_DEMO_'+rule+'_ENABLED']:'yes'}),/INVALID/);
 assert.equal(appointmentTiming({APP_ENV:'staging',VITAL_APPOINTMENT_DEMO_ENABLED:'true',VITAL_DEMO_CODE_LEAD_MINUTES:'1'}).minutes.CODE_LEAD,1);
});

import {completionPermissions} from '../src/eda/modules/appointment/completion-permissions.js';
import {createRecordsLifecycle} from '../src/eda/modules/records/lifecycle.js';
import {createAppointmentMaintenance} from '../src/eda/modules/appointment/appointment-maintenance.js';
import type {Pool} from 'pg';
import {completionDue} from '../src/eda/modules/appointment/appointment-maintenance.js';
import {requestOrAppointmentExpired} from '../src/eda/modules/appointment/appointment-contracts.js';
import {hasLiveAppointmentAccess} from '../src/eda/modules/appointment/appointment-access.js';
import type {PoolClient} from 'pg';
import type {AppointmentRow} from '../src/eda/modules/appointment/appointment-contracts.js';

test('walkthrough relaxes time without patient-first completion or automatic transitions and rollback restores checks',async()=>{
 const original={...process.env};try{
  process.env.APP_ENV='staging';process.env.VITAL_APPOINTMENT_DEMO_ENABLED='true';
  for(const r of timeRules)process.env['VITAL_DEMO_'+r+'_ENABLED']='false';
  const now=Date.now(),row={status:'confirmed',consultationType:'virtual',scheduledAt:new Date(now+3600000),proposedEndAt:new Date(now+7200000),slotEndsAt:null,completionDeadlineAt:new Date(now-1000),doctorConfirmedAt:null,patientConfirmedAt:null,paperworkLockedAt:null};
  assert.equal(completionPermissions(row,'doctor',true,false,now).canConfirmDone,true);
  assert.equal(completionPermissions(row,'patient',true,false,now).canConfirmDone,false);
  assert.equal(completionPermissions(row,'doctor',false,false,now).canConfirmDone,false);
  assert.equal(completionPermissions({...row,paperworkLockedAt:new Date()},'doctor',true,false,now).canConfirmDone,false);
  assert.equal(completionDue({...row,doctorConfirmedAt:new Date()},now),false);
  const noWrites={query:async()=>{throw Error('Unexpected expiry write');}} as unknown as PoolClient;
  await createRecordsLifecycle({} as never,()=>now).apply(noWrites,row as unknown as AppointmentRow,'expire',{operationId:'synthetic',beforeState:'confirmed',afterState:'confirmed',effectiveAt:new Date(now)});
  const maintenance=createAppointmentMaintenance({query:async()=>{throw Error('Unexpected automatic selection');}} as unknown as Pool,{records:{apply:async()=>{throw Error('Unexpected automatic transition');}}},undefined,()=>now);
  assert.equal((await maintenance.lifecycle()).processed,0);

  assert.equal(requestOrAppointmentExpired({...row,status:'pending',scheduledAt:new Date(now-1000)},now),false);
  const db={query:async(sql:string)=>({rows:sql.includes('appointment_access')?[{patientId:'p',doctorId:'d',grantedAt:new Date(),grantUntil:new Date(now-1000)}]:sql.includes('records_episode_grants')?[{status:'historical'}]:[{accepted:true}],rowCount:1})} as unknown as PoolClient;
  assert.equal(await hasLiveAppointmentAccess(db,{...row,id:'a',patientId:'p',doctorId:'d'} as unknown as AppointmentRow,now),false);
  process.env.VITAL_APPOINTMENT_DEMO_ENABLED='false';
  assert.equal(completionPermissions(row,'doctor',true,false,now).canConfirmDone,false);
  assert.equal(requestOrAppointmentExpired({...row,status:'pending',scheduledAt:new Date(now-1000)},now),true);
  assert.equal(completionDue({...row,doctorConfirmedAt:null},now),false);
 }finally{for(const key of Object.keys(process.env))if(!(key in original))delete process.env[key];Object.assign(process.env,original);}
});
