import { accessFixtureSql } from './fixtures/appointment-access.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import type { Pool } from 'pg';
import type { Actor } from '../src/eda/contracts/actor.js';
import { DomainError } from '../src/eda/contracts/actor.js';
import { createAppointmentReads, serializeReadSlot } from '../src/eda/modules/appointment/appointment-reads.js';
import { appointmentRuntime } from '../src/eda/modules/appointment/appointment-runtime.js';

function fixture(withDraft=false,withRelationships=false){
  const authId=randomUUID(),userId=randomUUID(),id=randomUUID(),patientAuthId=randomUUID();
  const actor:Actor={authId,role:'doctor',resource:authId,scopes:['appointments.requests.read'],correlationId:randomUUID(),isSuperAdmin:false,serviceId:'vital-web'};
  const row={id,doctorId:userId,patientId:randomUUID(),doctorAuthId:authId,patientAuthId,status:'pending',consultationType:'virtual',version:2,
    scheduledAt:new Date('2026-10-16T01:00:00Z'),proposedEndAt:new Date('2026-10-16T02:00:00Z'),billingLineageId:randomUUID(),associationVersion:1,sourceAppointmentId:null};
  const calls:{sql:string;args:unknown[]}[]=[];let revoked=false;
  const draft={id:randomUUID(),version:0,slotDate:'2099-12-01',startTime:'23:30:00',endTime:'00:30:00',consultationType:'virtual',isPublished:false,appointments:[]};
  const relation={id:randomUUID(),status:'pending',sourceAppointmentId:id,followUpOfAppointmentId:null,scheduledAt:row.scheduledAt,
    proposedEndAt:row.proposedEndAt,updatedAt:row.scheduledAt,cancellationReason:null,slotDate:null,startTime:null,endTime:null,statusLogs:[]};
  const query=async(sql:string,args:unknown[]=[])=>{calls.push({sql,args});
    const privacy=accessFixtureSql(sql,args,row);if(privacy)return privacy;
    if(/^(BEGIN|COMMIT|ROLLBACK)/.test(sql))return{rows:[]};
    if(sql.includes(' AS revision')&&sql.includes('COUNT(*)'))return{rows:[{revision:'fixture',total:sql.includes('SELECT a.*,p.')||withDraft&&sql.includes('FROM schedules s WHERE')&&args[3]===false||withRelationships&&sql.includes('SELECT a.id,a.status')&&args[4]!==false?'1':'0'}]};
    if(sql.includes('SELECT md5(jsonb_build_array'))return{rows:[{revision:'a'.repeat(32)}]};
    if(sql.startsWith('SELECT generation FROM patient_directory_state'))return{rows:[{generation:'published'}]};
    if(sql.includes('SELECT p.* FROM vital_'))return{rows:revoked?[]:[{userId,specialty:'Cardiology',availabilityType:'both'}]};
    if(sql.includes('SELECT a.*,p.'))return{rows:[row]};
    if(sql.startsWith('SELECT a.*, p.'))return{rows:[row]};
    if(sql==='SELECT id,"patientId","doctorId" FROM appointments WHERE id=$1')return{rows:[row]};
    if(sql==='SELECT "sourceAppointmentId" FROM appointments WHERE id=$1')return{rows:[{sourceAppointmentId:row.sourceAppointmentId}]};
    if(sql.includes('SELECT a.id,a.status'))return{rows:withRelationships&&args[4]!==false?[relation]:[]};
    if(sql.includes('SELECT id,version FROM appointments'))return{rows:[{id:row.id,version:row.version}]};
    if(sql.includes('SELECT EXISTS'))return{rows:[{active:true}]};
    if(sql.includes('FROM schedules s WHERE'))return{rows:withDraft&&args[3]===false?[draft]:[]};
    if(sql.includes('SELECT id,"fromStatus"')||sql.includes('SELECT a.id,a.status'))return{rows:[]};
    throw new Error('UNEXPECTED_READ:'+sql);
  };
  const pool={query,connect:async()=>({query,release(){}})} as unknown as Pool;
  const reads=createAppointmentReads(pool,{payment:{byAppointment:async()=>null}});
  return{actor,row,calls,reads,pool,draft,relation,revoke:()=>{revoked=true;}};
}

test('rescheduled locked doctor relationships have empty items, zero total and a consistent validation cursor',async()=>{
  const f=fixture(false,true);
  Object.assign(f.row,{relationshipsRevision:'nonempty'});
  const list=await f.reads.list({...f.actor,scopes:['appointments.read']});
  assert.equal(list.children[f.row.id].relationships,false);
  f.row.status='rescheduled';
  const actor={...f.actor,resource:f.row.id,scopes:['appointments.read']};
  const page=await f.reads.relationships(actor,f.row.id);
  assert.deepEqual(page.items,[]);assert.equal(page.meta.total,0);assert.equal(page.meta.nextCursor,null);
  const validated=await f.reads.relationships(actor,f.row.id,{cursor:page.meta.validationCursor});
  assert.deepEqual(validated.meta,page.meta);
  const queries=f.calls.filter(c=>c.sql.includes('SELECT a.id,a.status'));
  assert.ok(queries.length>=4);
  assert.ok(queries.every(c=>c.args[4]===false&&c.sql.includes('AND $5::boolean')));
});

test('patient and unlocked doctor relationship reads retain authorized reschedule rows',async()=>{
  const f=fixture(false,true),actor={...f.actor,role:'patient' as const,authId:f.row.patientAuthId,resource:f.row.id,scopes:['appointments.read']};
  // The fixture membership is doctor-owned; represent the owning patient membership explicitly.
  const query=f.pool.query.bind(f.pool);
  f.pool.query=(async(sql:string,args:unknown[]=[])=>sql.includes('SELECT p.* FROM vital_patients')
    ?{rows:[{userId:f.row.patientId}]}:query(sql,args)) as typeof f.pool.query;
  const reads=createAppointmentReads(f.pool);
  const patient=await reads.relationships(actor,f.row.id);
  assert.equal(patient.meta.total,1);assert.equal(patient.items[0]?.id,f.relation.id);
  f.row.status='confirmed';f.row.scheduledAt=new Date('2098-01-01');f.row.proposedEndAt=new Date('2098-01-01T01:00:00Z');
  const doctor=await reads.relationships({...f.actor,resource:f.row.id,scopes:['appointments.read']},f.row.id);
  assert.equal(doctor.meta.total,1);assert.equal(doctor.items[0]?.id,f.relation.id);
  f.row.status='rescheduled';
  await assert.rejects(reads.relationships({...f.actor,resource:f.row.id,scopes:['appointments.read']},f.row.id,{cursor:doctor.meta.validationCursor}),
    {code:'APPOINTMENT_READ_CURSOR_INVALID'});
});

test('relationship access closing during pagination fails safely instead of returning stale clinical links',async()=>{
  const f=fixture(false,true);f.row.status='confirmed';
  f.row.scheduledAt=new Date('2098-01-01');f.row.proposedEndAt=new Date('2098-01-01T01:00:00Z');
  const connect=f.pool.connect.bind(f.pool);
  f.pool.connect=(async()=>{
    const tx=await connect(),query=tx.query.bind(tx);
    tx.query=(async(sql:string,args:unknown[]=[])=>{
      const result=await query(sql,args);
      if(sql.startsWith('SELECT r.*')&&sql.includes('SELECT a.id,a.status'))f.row.status='rescheduled';
      return result;
    }) as typeof tx.query;
    return tx;
  }) as typeof f.pool.connect;
  await assert.rejects(f.reads.relationships({...f.actor,resource:f.row.id,scopes:['appointments.read']},f.row.id),
    {status:409,code:'APPOINTMENT_READ_SNAPSHOT_CHANGED'});
});
test('appointment reads enforce exact request scope resource role and current membership',async()=>{
  const f=fixture();
  for(const actor of[{...f.actor,scopes:['appointments.read']},{...f.actor,resource:randomUUID()},{...f.actor,role:'patient' as const}]){
    await assert.rejects(f.reads.listRequests(actor),e=>e instanceof DomainError&&e.status===403);
  }
  f.revoke();await assert.rejects(f.reads.listRequests(f.actor),e=>e instanceof DomainError&&e.code==='APPOINTMENT_MEMBERSHIP_REVOKED');
});
test('appointment pending requests bind owning doctor and pending status without mutations',async()=>{
  const f=fixture(),result=await f.reads.listRequests(f.actor);
  assert.equal(result.requests[0]?.id,f.row.id);assert.equal(result.requests[0]?.patientAuthId,null);assert.equal(result.requests[0]?.patientNameAuthId,f.row.patientAuthId);assert.equal(result.requests[0]?.canViewPatientName,true);assert.equal(result.requests[0]?.access.identityUnlocked,false);
  const query=f.calls.find(c=>c.sql.startsWith('SELECT r.*')&&c.sql.includes('SELECT a.*,p.'))!;
  assert.equal(query.args[0],f.row.doctorId);assert.equal(query.args[1],'pending');assert.match(query.sql,/createdAt"::timestamp DESC/);
  assert.equal(result.requests[0]?.payment,null);assert.equal(result.requests[0]?.consultation,null);
  assert.ok(f.calls.every(c=>! /INSERT|UPDATE|DELETE/.test(c.sql)));
});
test('appointment runtime reads stored virtual payment status with checkout disabled', async () => {
  const { actor, pool, row } = fixture();
  const integrationsPool = {
    async query(sql: string, values: unknown[]) {
      assert.match(sql, /^SELECT .* FROM payments WHERE /);
      assert.deepEqual(values, [row.id]);
      return { rows: [{
        appointmentId: row.id, billingLineageId: row.billingLineageId, associationVersion: row.associationVersion,
        patientAuthId: row.patientAuthId, doctorAuthId: row.doctorAuthId,
        paymentProvider: 'paymongo', status: 'pending', amount: '400.00',
        checkoutUrl: 'https://checkout.paymongo.com/fixture', paidAt: null, refundEligible: null,
      }] };
    },
  } as unknown as Pool;
  const runtime = appointmentRuntime({ corePool: pool, integrationsPool }, undefined, {
    VITAL_EDA_ENABLED: 'true',
    VITAL_EDA_APPOINTMENT_ENABLED: 'true',
    VITAL_EDA_PAYMENT_ENABLED: 'false',
  });
  assert.ok(runtime?.reads);
  const result = await runtime.reads.list({ ...actor, role: 'patient', scopes: ['appointments.read'] });
  assert.deepEqual(result.appointments[0]?.payment, {
    paymentProvider: 'paymongo', status: 'pending', amount: '400.00', checkoutUrl: null,
    paidAt: null, refundEligible: null,
  });
});
test('appointment reads reject invalid page sizes dates and stale payment associations',async()=>{
  const f=fixture();await assert.rejects(f.reads.listRequests(f.actor,{limit:51}));
  await assert.rejects(f.reads.list({...f.actor,scopes:['appointments.read']},{dateFrom:'2026-02-30'}));
  const g=fixture();const reads=createAppointmentReads(g.pool,{payment:{byAppointment:async()=>({billingLineageId:randomUUID()}) as never}});
  await assert.rejects(reads.listRequests(g.actor),e=>e instanceof DomainError&&e.code==='APPOINTMENT_PAYMENT_READ_STALE');
});
test('appointment list date filters use inclusive Philippine dates and owning patient identity',async()=>{
  const f=fixture();await f.reads.list({...f.actor,role:'patient',scopes:['appointments.read']},{status:'approved',dateFrom:'2026-10-15',dateTo:'2026-10-15'});
  const q=f.calls.find(c=>c.sql.startsWith('SELECT r.*')&&c.sql.includes('SELECT a.*,p.'))!;
  assert.match(q.sql,/a\."patientId"=\$1/);assert.equal(q.args[1],'approved');assert.equal((q.args[2] as Date).toISOString(),'2026-10-14T16:00:00.000Z');
  assert.equal((q.args[3] as Date).toISOString(),'2026-10-15T16:00:00.000Z');
});
test('appointment slots preserve overnight expiry competing requests and public privacy',()=>{
  const row={id:randomUUID(),version:1,slotDate:'2026-10-15',startTime:'23:00:00',endTime:'01:00:00',isPublished:true,consultationType:'both',
    appointments:[{id:randomUUID(),status:'pending',consultationType:'virtual',patientId:randomUUID()}]};
  const slot=serializeReadSlot(row,Date.parse('2026-10-15T16:30:00Z'));
  assert.equal(slot.endsNextDay,true);assert.equal(slot.isExpired,false);assert.equal(slot.isSelectable,true);assert.equal(slot.hasPendingRequest,true);
  const publicSlot=serializeReadSlot(row,Date.parse('2026-10-15T17:00:00Z'),true);
  assert.equal(publicSlot.isExpired,true);assert.deepEqual(publicSlot.pendingAppointments,[]);
  row.appointments[0]!.status='confirmed';assert.equal(serializeReadSlot(row,0).isSelectable,false);
});
test('appointment owner absence gates payment and patient dashboard instead of synthetic empty values',async()=>{
  const f=fixture();await assert.rejects(createAppointmentReads(f.pool).listRequests(f.actor),e=>e instanceof DomainError&&e.code==='APPOINTMENT_PAYMENT_READ_UNAVAILABLE');
  await assert.rejects(f.reads.dashboard({...f.actor,role:'patient',scopes:['appointments.dashboard.read']}),e=>e instanceof DomainError&&e.code==='APPOINTMENT_DASHBOARD_RECORDS_NOTIFICATIONS_READ_UNAVAILABLE');
  const result=await f.reads.schedules({...f.actor,scopes:['appointments.schedule.read']});
  assert.deepEqual(result.doctor,{specialty:'Cardiology',availabilityType:'both',hasActivePaymentQr:true});assert.deepEqual(result.slots,[]);
  assert.equal(result.meta.total,0);assert.equal(result.meta.nextCursor,null);
});

test('SCH-05 doctor read includes an unpublished unbooked overnight draft without making it selectable',async()=>{
  const f=fixture(true);
  const result=await f.reads.schedules({...f.actor,scopes:['appointments.schedule.read']});
  assert.equal(result.meta.total,1);
  assert.equal(result.slots[0].id,f.draft.id);
  assert.equal(result.slots[0].isPublished,false);
  assert.equal(result.slots[0].isSelectable,false);
  assert.equal(result.slots[0].endsNextDay,true);
  assert.deepEqual(result.slots[0].appointments,[]);
  assert.deepEqual(result.slots[0].pendingAppointments,[]);
  await assert.rejects(f.reads.schedules({...f.actor,role:'patient',scopes:['appointments.schedule.read']}),{status:403});
  f.revoke();await assert.rejects(f.reads.schedules({...f.actor,scopes:['appointments.schedule.read']}),{code:'APPOINTMENT_MEMBERSHIP_REVOKED'});
});


test('doctor search and view filters bind before pagination and detail selection remains owner scoped',async()=>{
 const f=fixture(),actor={...f.actor,scopes:['appointments.read']};
 const page=await f.reads.list(actor,{q:'Ana',view:'logs',limit:20,overlap:'true',dateFrom:'2026-10-01',dateTo:'2026-10-31'});
 const call=f.calls.find(c=>c.sql.startsWith('SELECT r.*')&&c.sql.includes('SELECT a.*,p.'))!;
 assert.equal(call.args[0],f.row.doctorId);assert.equal(call.args[6],'Ana');assert.equal(call.args[7],'logs');assert.equal(call.args[9],true);assert.equal(call.args.at(-1),21);
 assert.match(call.sql,/patient_directory_entries/);assert.match(call.sql,/POSITION/);assert.ok(!call.sql.includes('de.email'));
 await assert.rejects(f.reads.list(actor,{q:'different',view:'logs',cursor:page.meta.validationCursor}),{code:'APPOINTMENT_READ_CURSOR_INVALID'});
 await assert.rejects(f.reads.list(actor,{limit:51}));
 await f.reads.list(actor,{appointmentId:f.row.id});
 assert.ok(f.calls.some(c=>c.args[8]===f.row.id&&c.sql.includes('a.id=$9')));
});

test('doctor calendar month bounds are applied before paging with an overnight end predicate',async()=>{
 const f=fixture(true);await f.reads.schedules({...f.actor,scopes:['appointments.schedule.read']},{dateFrom:'2099-12-01',dateTo:'2099-12-31'});
 const call=f.calls.find(c=>c.sql.startsWith('SELECT r.*')&&c.sql.includes('FROM schedules s WHERE'))!;
 assert.deepEqual(call.args.slice(4,6),['2099-12-01','2099-12-31']);assert.ok(call.sql.includes('END > $5::date'));
 await assert.rejects(f.reads.schedules({...f.actor,scopes:['appointments.schedule.read']},{dateFrom:'2099-12-31',dateTo:'2099-12-01'}));
});
