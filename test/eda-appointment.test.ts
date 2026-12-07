import {submitNativeDispute,receiveNativeEvent,respondNativeDispute,confirmNativeTimeout,readNativeDispute,nativeEvent,type NativeEvent} from '../src/eda/modules/appointment/native-dispute.js';
import {DoctorAbsenceTooEarlyError} from '../src/eda/contracts/actor.js';
import { createBookingAcknowledgments } from '../src/eda/modules/appointment/booking-acknowledgment.js';
import { createAppointmentSaga } from '../src/eda/modules/appointment/appointment-saga.js';
import { existsSync } from 'node:fs';
import { accessFixtureSql } from './fixtures/appointment-access.js';
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { Pool } from "pg";
import type { Actor } from "../src/eda/contracts/actor.js";
import { DomainError } from "../src/eda/contracts/actor.js";
import { parseEvent } from "../src/eda/contracts/events.js";
import { appointmentCommand, createAppointmentModule, assertCalendarAvailable,resolveOpenProposals,appointmentTransition } from "../src/eda/modules/appointment/appointment.js";
import { appointmentExpired, slotInterval, scheduleInput, type AppointmentRow } from "../src/eda/modules/appointment/appointment-contracts.js";
import { completionDue, createAppointmentMaintenance } from "../src/eda/modules/appointment/appointment-maintenance.js";
import { appointmentRuntime } from "../src/eda/modules/appointment/appointment-runtime.js";
import { emergencyContactSchema, complaintSchema, intakeSchema } from "../src/eda/modules/appointment/appointment-intake.js";
import { selectionHash,type VideoSelection,type VideoPreparationReceipt } from '../src/eda/modules/video/contracts.js';

const statusIs=(status:number)=>(error:unknown)=>error instanceof DomainError&&error.status===status;
function fixture(){
  const scheduleSlotId=randomUUID(),now=Date.now(),doctorId=randomUUID(),patientId=randomUUID(),doctorAuthId=randomUUID(),patientAuthId=randomUUID(),id=randomUUID();
  const row:AppointmentRow={id,doctorId,patientId,doctorAuthId,patientAuthId,status:"pending",version:0,billingLineageId:randomUUID(),associationVersion:1,
    scheduledAt:new Date(now+3600000),proposedEndAt:new Date(now+7200000),slotEndsAt:null,scheduleSlotId:null,consultationType:"virtual",sourceAppointmentId:null,
    appointmentKind:"standard",patientRescheduleCount:0,doctorRescheduleCount:0,ehrCaseId:null,doctorConfirmedAt:null,patientConfirmedAt:null,
    completionDeadlineAt:null,paperworkLockedAt:null,completedAt:null,proposalRole:null};
  let state={bookingSnapshots:new Map<string,unknown>(),row,proposals:new Map<string,AppointmentRow>(),commands:new Map<string,Record<string,unknown>>(),events:[] as Record<string,unknown>[],workflows:new Map<string,Record<string,unknown>>(),logs:[] as unknown[][]};
  const slot={id:scheduleSlotId,doctorId,slotDate:new Date("2099-01-02T00:00:00Z"),startTime:"23:45",endTime:"01:00",consultationType:"both",isPublished:true};
  let blocked=false,occupied=false,quoted=false; let complaint:string|null="Headache"; const billingInserts: Array<{sql:string;args:unknown[]}> = [];
  let previous=structuredClone(state);let revoked=false,failOutbox=false,hasProposal=false;
  const pendingConflicts:string[]=[];
  const calls:string[]=[];const effects:string[]=[];
  const tx={async query(sql:string,args:unknown[]=[]):Promise<{rows:any[];rowCount:number}>{
    calls.push(sql);
    const privacy=accessFixtureSql(sql,args,state.row);if(privacy)return privacy;
    if(sql==='SELECT pg_notify($1,$2)::text') { assert.equal(args[0],'vital_appointment_events'); const hint=JSON.parse(String(args[1])); assert.deepEqual(Object.keys(hint).sort(),['appointmentId','kind']); assert.equal(hint.kind,'eligibility'); return{rows:[],rowCount:1}; }
    if(sql.startsWith('SELECT "chiefComplaint" FROM pre_consultations'))return{rows:[{chiefComplaint:complaint}],rowCount:1};
    if(sql.startsWith('SELECT "approvedText","approvedHash","sourceHash"'))return{rows:[{approvedText:'Historical patient-reported intake',approvedHash:'same',sourceHash:'same'}],rowCount:1};
    if(sql.startsWith('SELECT id,"appointmentId","targetAppointmentId",kind,'))return{rows:state.workflows.has(String(args[0]))?[state.workflows.get(String(args[0]))]:[],rowCount:1};
    if(sql.startsWith('SELECT * FROM appointment_booking_acknowledgments')){
      const snapshot=state.bookingSnapshots.get(String(args[0]));
      return{rows:snapshot?[{snapshot,reference:'BOOK-TEST',issuedAt:new Date(now),supersededBy:null}]:[],rowCount:snapshot?1:0};
    }
    if(sql.startsWith('UPDATE appointment_booking_acknowledgments'))return{rows:[],rowCount:1};
    if(sql.startsWith('UPDATE appointments SET "associationVersion"')){
      Object.assign(state.proposals.get(String(args[0]))!,{associationVersion:args[1],patientRescheduleCount:args[2],doctorRescheduleCount:args[3]});
      return{rows:[],rowCount:1};
    }
    if(sql.startsWith('INSERT INTO appointment_booking_acknowledgments')){state.bookingSnapshots.set(String(args[0]),JSON.parse(String(args[2])));return{rows:[],rowCount:1};}
    if(sql.startsWith('SELECT 1 FROM appointment_booking_acknowledgments'))return{rows:state.bookingSnapshots.has(String(args[0]))?[{exists:1}]:[],rowCount:state.bookingSnapshots.has(String(args[0]))?1:0};
    if(sql==="BEGIN"){previous=structuredClone(state);return{rows:[],rowCount:0};}
    if(sql==="ROLLBACK"){state=previous;return{rows:[],rowCount:0};}
    if(sql==="COMMIT"||sql.includes("pg_advisory_xact_lock"))return{rows:[],rowCount:0};
    if(sql.startsWith('SELECT * FROM schedules'))return{rows:args[0]===slot.id&&args[1]===slot.doctorId&&slot.isPublished?[slot]:[],rowCount:1};
    if(sql.startsWith('SELECT "doctorId" FROM schedules'))return{rows:args[0]===slot.id&&slot.isPublished?[{doctorId:slot.doctorId}]:[],rowCount:1};
    if(sql.startsWith('SELECT d.* FROM vital_doctors'))return{rows:[{userId:doctorId,isDoctorOnboardingComplete:true,specialty:"Test",availabilityType:"both"}],rowCount:1};
    if(sql.includes("SELECT p.* FROM vital_")||sql.startsWith("SELECT p.*,u.version,u.role FROM vital_patients"))return{rows:revoked?[]:[{userId:sql.includes("vital_doctors")?doctorId:patientId,isRecordAvailable:true,isOnboardingComplete:true,ehrPatientId:patientId,emergency_contact_name:"Test Contact",emergency_contact_relationship:"Sibling",emergency_contact_phone:"+639123456789"}],rowCount:revoked?0:1};
    if(sql.includes("SELECT * FROM command_operations"))return{rows:state.commands.has(String(args[1]))?[state.commands.get(String(args[1]))]:[],rowCount:0};
    if(sql.includes('SELECT a.id FROM appointments')&&sql.includes("a.status='pending'")&&sql.includes('ORDER BY a."createdAt",a.id'))return{rows:pendingConflicts.map(id=>({id})),rowCount:pendingConflicts.length};
    if(sql.includes("INSERT INTO command_operations")){state.commands.set(String(args[2]),{action:args[3],resourceId:args[4],requestHash:args[5],status:"completed",result:JSON.parse(String(args[6]))});return{rows:[],rowCount:1};}
    if(sql.includes("SELECT a.*"))return{rows:sql.includes('a.id<>$2')||sql.includes('a."sourceAppointmentId"=$1')?[]:[structuredClone(state.proposals.get(String(args[0]))??state.row)],rowCount:1};
    if(sql.startsWith('INSERT INTO pre_consultations'))return{rows:[],rowCount:1};
    if(sql.startsWith('INSERT INTO appointments')&&!sql.includes('"sourceAppointmentId"')){state.proposals.set(String(args[0]),{...structuredClone(state.row),id:String(args[0]),scheduleSlotId:String(args[3]),scheduledAt:args[5] as Date,proposedEndAt:args[6] as Date});return{rows:[],rowCount:1};}
    if(sql.startsWith('INSERT INTO consent_records'))return{rows:[],rowCount:1};
    if(sql.startsWith('INSERT INTO appointments')){
      assert.ok(sql.includes('"patientRescheduleCount","doctorRescheduleCount"'));
      state.proposals.set(String(args[0]),{...structuredClone(state.row),id:String(args[0]),sourceAppointmentId:String(args[3]),
        status:String(args[5]),scheduledAt:args[6] as Date,proposedEndAt:args[7] as Date,billingLineageId:String(args[8]),
        associationVersion:Number(args[9]),patientRescheduleCount:Number(args[10]),doctorRescheduleCount:Number(args[11]),version:0,scheduleSlotId:args[12] as string|null});
      return{rows:[],rowCount:1};
    }
    if(sql.includes('SELECT a.id FROM appointments a LEFT JOIN schedules s')&&sql.includes('maintenanceDueAt'))return{rows:[{id}],rowCount:1};
    if(sql.includes("SELECT id FROM appointments WHERE"))return{rows:hasProposal?[{id:randomUUID()}]:[],rowCount:hasProposal?1:0};
    if(sql.includes("SELECT id FROM doctor_date_blocks"))return{rows:blocked?[{id:randomUUID()}]:[],rowCount:blocked?1:0};
    if(sql.includes("SELECT a.id FROM appointments")&&sql.includes("approved"))return{rows:occupied?[{id:randomUUID()}]:[],rowCount:occupied?1:0};
    if(sql.includes("SELECT id FROM saga_operations")||sql.includes("SELECT id FROM doctor_date_blocks")||sql.includes("SELECT a.id FROM appointments")||sql.includes("SELECT id FROM slot_reservations"))return{rows:[],rowCount:0};
    if(sql.includes("UPDATE appointments SET status=")){const row=state.proposals.get(String(args[0]))??state.row;row.status=String(args[1]);row.version++;return{rows:[{version:row.version}],rowCount:1};}
    if(sql.startsWith('UPDATE appointments SET "doctorConfirmedAt"=$2,"completedAt"=$2')){state.row.doctorConfirmedAt=args[1] as Date;state.row.completedAt=args[1] as Date;return{rows:[],rowCount:1};}
    if(sql.includes('UPDATE appointments SET "doctorConfirmedAt"')){state.row.doctorConfirmedAt=args[1] as Date;state.row.patientConfirmedAt=args[2] as Date;state.row.completionDeadlineAt=args[3] as Date;state.row.version++;return{rows:[],rowCount:1};}
    if(sql.includes('UPDATE appointments SET "maintenanceDueAt"'))return{rows:[],rowCount:1};
    if(sql.includes('UPDATE appointments SET "expiryProcessedAt"')){state.row.status=String(args[3]);state.row.version++;return{rows:[{version:state.row.version}],rowCount:1};}
    if(sql.includes('UPDATE appointments SET "rejectionReason"')||sql.includes('UPDATE appointments SET "completedAt"')||sql.includes('UPDATE appointments SET "ehrCaseId"'))return{rows:[],rowCount:1};
    if(sql.includes("INSERT INTO appointment_logs")){state.logs.push(args);return{rows:[],rowCount:1};}
    if(sql.includes("INSERT INTO outbox_events")){if(failOutbox)throw new Error("OUTBOX_TEST_FAILURE");const event=parseEvent({eventId:args[0],eventType:args[1],schemaVersion:1,producer:args[2],aggregateId:args[3],aggregateVersion:args[4],correlationId:args[5],causationId:args[6],occurredAt:args[7],data:JSON.parse(String(args[8]))});state.events.push(event);return{rows:[],rowCount:1};}
    if(sql.includes("INSERT INTO appointment_workflows")){state.workflows.set(String(args[0]),{id:args[0],appointmentId:args[1],actorAuthId:args[2],kind:args[3],inputHash:args[4],expectedVersion:args[5],prepareOperationId:args[6],expiresAt:args[7],state:"prepared",externalStartedAt:null,receipt:null});return{rows:[],rowCount:1};}
    if(sql.includes("UPDATE appointment_workflows SET state='abandoned'"))return{rows:[],rowCount:0};
    if(sql.includes('SELECT id FROM appointment_workflows'))return{rows:[],rowCount:0};
    if(sql.includes('UPDATE appointment_workflows SET "videoSelectionHash"')){Object.assign(state.workflows.get(String(args[0]))!,{videoSelectionHash:args[1],videoTargetVersion:args[2],videoCorrelationId:args[3]});return{rows:[],rowCount:1};}
    if(sql.includes('UPDATE appointment_workflows SET "videoReceipt"')){Object.assign(state.workflows.get(String(args[0]))!,{videoReceipt:JSON.parse(String(args[1])),videoProcessingState:'prepared'});return{rows:[],rowCount:1};}
    if(sql.includes("SELECT * FROM appointment_workflows")){const w=state.workflows.get(String(args[0]));return{rows:w&&w.actorAuthId===args[1]?[structuredClone(w)]:[],rowCount:w?1:0};}
    if(sql.includes('UPDATE appointment_workflows SET "externalStartedAt"')){state.workflows.get(String(args[0]))!.externalStartedAt=args[1];return{rows:[],rowCount:1};}
    if(sql.includes('UPDATE appointment_workflows SET "targetAppointmentId"')){state.workflows.get(String(args[0]))!.targetAppointmentId=args[1];return{rows:[],rowCount:1};}
    if(sql.includes("UPDATE appointment_workflows SET state=")){state.workflows.get(String(args[0]))!.state="committed";return{rows:[],rowCount:1};}
    if(sql.includes('SELECT "ehrPatientId" FROM vital_patients'))return{rows:[{ehrPatientId:patientId}],rowCount:1};
    if(sql.includes("SELECT * FROM appointment_payment_projections"))return{rows:[{paymentId:randomUUID(),sourceVersion:1,status:"paid",reviewRequired:false,billingLineageId:state.row.billingLineageId,associationVersion:state.row.associationVersion}],rowCount:1};
    if(sql.includes("FROM appointment_billing_quotes"))return{rows:quoted?[{billingLineageId:state.row.billingLineageId}]:[],rowCount:quoted?1:0};
    if(sql.includes("INSERT INTO appointment_billing_intents")){billingInserts.push({sql,args});return{rows:[],rowCount:1};}
    throw new Error("UNEXPECTED_TEST_SQL:"+sql);
  },release(){}};
  const pool={connect:async()=>tx,query:tx.query.bind(tx)} as unknown as Pool;
  const actor=(action:string,role:"doctor"|"patient"="doctor",resource=id):Actor=>({authId:role==="doctor"?doctorAuthId:patientAuthId,role,resource,
    scopes:["appointments."+action],correlationId:randomUUID(),serviceId:"vital-web",isSuperAdmin:false});
  const meta=()=>({operationId:randomUUID(),requestHash:"a".repeat(64)});
  const participant={prepare:async()=>{throw new Error("PARTICIPANT_NOT_USED");},abort:async()=>{},finalize:async()=>{}};
  const receipts=new Map<string,VideoPreparationReceipt>();
  const owners={bookingNames:async()=>({patientName:"Synthetic Patient",doctorName:"Synthetic Doctor"}),records:{apply:async(_tx:unknown,_row:unknown,action:string)=>{effects.push(action);},beforeDoctorAcknowledgement:async()=>{}},video:{validate:async()=>{},participant,
    prepareWorkflow:async(workflowId:string,selection:VideoSelection)=>{const receipt={workflowId,sourceAppointmentId:id,targetAppointmentId:id,expectedSourceVersion:0,expectedTargetVersion:0,billingLineageId:state.row.billingLineageId,associationVersion:1,selectionHash:selectionHash(selection),resourceId:randomUUID(),resourceVersion:0,freezeToken:randomUUID()};receipts.set(workflowId,receipt);return receipt;},
    finalizeWorkflow:async(workflowId:string)=>{state.workflows.get(workflowId)!.videoProcessingState='finalized';return receipts.get(workflowId)!;}},
    financial:{verifyPaid:async()=>{}}};
  return{blankComplaint:()=>{complaint=null;},now,id,patientId,patientAuthId,scheduleSlotId,slot,block:()=>{blocked=true;},occupy:()=>{occupied=true;},quote:()=>{quoted=true;},billingInserts,pool,tx,calls,effects,actor,meta,owners,state:()=>state,revoke:()=>{revoked=true;},fail:()=>{failOutbox=true;},proposal:()=>{hasProposal=true;},
    conflict:()=>{const id=randomUUID();pendingConflicts.push(id);return id;},
    module:(enabled=false)=>createAppointmentModule(pool,enabled?owners:{},()=>now)};
}

for(const role of ['patient','doctor'] as const){
  test(`EDA Appointment ${role} exhausted reschedule proposal is denied before writes`,async()=>{
    const f=fixture();Object.assign(f.state().row,{status:'confirmed',patientRescheduleCount:role==='patient'?1:0,doctorRescheduleCount:role==='doctor'?3:0});
    const before=structuredClone(f.state());
    await assert.rejects(f.module().propose(f.actor('reschedule',role),f.id,f.meta(),{
      expectedVersion:0,reason:'New time',...(role==='patient'?{scheduleSlotId:f.scheduleSlotId}:{slotDate:'2099-01-02',startTime:'10:00',endTime:'11:00'}),
    }),error=>error instanceof DomainError&&error.status===409&&error.code==='RESCHEDULE_LIMIT_REACHED');
    assert.deepEqual(f.state(),before);
    assert.ok(!f.calls.some(sql=>/^(INSERT|UPDATE|DELETE) /.test(sql)));
  });

  test(`EDA Appointment ${role} proposal inherits both counters without consuming quota on replay`,async()=>{
    const f=fixture();Object.assign(f.state().row,{status:'confirmed',patientRescheduleCount:role==='patient'?0:1,doctorRescheduleCount:role==='doctor'?2:2});
    const source=structuredClone(f.state().row),meta=f.meta(),actor=f.actor('reschedule',role);
    const input={expectedVersion:0,reason:'New time',...(role==='patient'?{scheduleSlotId:f.scheduleSlotId}:{slotDate:'2099-01-02',startTime:'10:00',endTime:'11:00'})};
    const result=await f.module().propose(actor,f.id,meta,input);
    const proposal=f.state().proposals.get(result.id)!;
    assert.equal(proposal.sourceAppointmentId,f.id);
    assert.equal(proposal.status,role==='doctor'?'pending_patient_confirmation':'pending');
    assert.equal(proposal.patientRescheduleCount,source.patientRescheduleCount);
    assert.equal(proposal.doctorRescheduleCount,source.doctorRescheduleCount);
    assert.deepEqual(f.state().row,source);
    const committed=structuredClone(f.state());
    assert.deepEqual(await f.module().propose(actor,f.id,meta,input),result);
    assert.deepEqual(f.state(),committed);
    assert.equal(f.state().proposals.size,1);
  });

  test(`EDA Appointment ${role} proposal rejection preserves source and proposal counters on replay`,async()=>{
    const f=fixture();Object.assign(f.state().row,{status:'confirmed',patientRescheduleCount:role==='patient'?0:1,doctorRescheduleCount:role==='doctor'?2:2});
    const source=structuredClone(f.state().row);
    const proposal=await f.module().propose(f.actor('reschedule',role),f.id,f.meta(),{
      expectedVersion:0,reason:'New time',...(role==='patient'?{scheduleSlotId:f.scheduleSlotId}:{slotDate:'2099-01-02',startTime:'10:00',endTime:'11:00'}),
    });
    const module=f.module(),meta=f.meta(),input={expectedVersion:proposal.version,reason:'Unavailable'};
    const actor=f.actor(role==='patient'?'reject':'decline-reschedule',role==='patient'?'doctor':'patient',proposal.id);
    const reject=()=>role==='patient'?module.reject(actor,proposal.id,meta,input):module.decline(actor,proposal.id,meta,input);
    const result=await reject();assert.equal(result.status,'rejected');
    assert.deepEqual(f.state().row,source);
    assert.equal(f.state().proposals.get(proposal.id)!.patientRescheduleCount,source.patientRescheduleCount);
    assert.equal(f.state().proposals.get(proposal.id)!.doctorRescheduleCount,source.doctorRescheduleCount);
    const committed=structuredClone(f.state());
    assert.deepEqual(await reject(),result);assert.deepEqual(f.state(),committed);
  });
}

test('EDA Appointment approval requires explicit pending-conflict confirmation before external preparation',async()=>{
  const f=fixture(),conflictId=f.conflict(),input={workflowId:randomUUID(),appointmentId:f.id,expectedVersion:0,kind:'approve',meetingUrl:'https://meet.google.com/abc-defg-hij'};
  await assert.rejects(f.module(true).prepareWorkflow(f.actor('workflow.prepare'),f.meta(),input),error=>error instanceof DomainError
    &&error.code==='APPOINTMENT_SLOT_PENDING_CONFLICTS'&&'conflictIds'in error&&JSON.stringify(error.conflictIds)===JSON.stringify([conflictId]));
  assert.equal(f.state().workflows.size,0);assert.equal(f.state().events.length,0);assert.equal(f.state().row.status,'pending');
  const accepted=await f.module(true).prepareWorkflow(f.actor('workflow.prepare'),f.meta(),{...input,confirmConflicts:true});
  assert.equal(accepted.workflowId,input.workflowId);assert.equal(f.state().workflows.size,1);assert.equal(f.state().row.status,'pending');
});

test("EDA Appointment calendar uses Philippine overnight intervals and end-time expiry",()=>{
  const range=slotInterval("2026-10-15","23:00","01:00");assert.equal(range.startsAt.toISOString(),"2026-10-15T15:00:00.000Z");assert.equal(range.endsAt.toISOString(),"2026-10-15T17:00:00.000Z");
  assert.throws(()=>slotInterval("2026-02-30","10:00","11:00"));assert.throws(()=>slotInterval("2026-10-15","10:00","10:00"));
  assert.equal(appointmentExpired({scheduledAt:range.startsAt,proposedEndAt:range.endsAt},range.startsAt.getTime()+1),false);
  assert.equal(appointmentExpired({scheduledAt:range.startsAt,proposedEndAt:range.endsAt},range.endsAt.getTime()),true);
  assert.equal(appointmentExpired({scheduledAt:range.startsAt},range.startsAt.getTime()),true);
  assert.equal(completionDue({scheduledAt:range.startsAt,proposedEndAt:null,slotEndsAt:range.endsAt,completionDeadlineAt:null,doctorConfirmedAt:range.endsAt},range.endsAt.getTime()+172800000),true);
});

test('EDA Appointment completion shares the patient retention fence before publishing its transition', async () => {
  const f = fixture();
  await appointmentTransition(f.tx as never, f.state().row, 'completed', f.actor('acknowledge'), f.meta().operationId, randomUUID());
  const fence = f.calls.findIndex(sql => sql.includes('pg_advisory_xact_lock'));
  const update = f.calls.findIndex(sql => sql.startsWith('UPDATE appointments SET status='));
  assert.ok(fence >= 0 && fence < update);
});
test("EDA Appointment schemas reject authority fields invalid intake and unsafe contacts",()=>{
  assert.throws(()=>scheduleInput.parse({slotDate:"2026-10-15",startTime:"10:00",endTime:"11:00",consultationType:"virtual",doctorId:randomUUID()}));
  assert.equal(emergencyContactSchema.parse({fullName:"Contact",relationship:"Parent",phoneNumber:"09123456789"}).phoneNumber,"+639123456789");
  assert.throws(()=>emergencyContactSchema.parse({fullName:"",relationship:"Parent",phoneNumber:"123"}));
  assert.equal(complaintSchema.parse("  "),null);assert.equal(complaintSchema.parse(undefined),null);assert.equal(complaintSchema.parse(" headache "),"headache");assert.throws(()=>complaintSchema.parse("x".repeat(2001)));
  assert.throws(()=>intakeSchema.parse({version:1,token:"forbidden"}));
});
test("EDA Appointment command replay binds actor action resource hash and current membership",async()=>{
  const f=fixture(),actor=f.actor("reject"),meta=f.meta();let executions=0;
  const run=()=>appointmentCommand(f.pool,actor,"reject",f.id,meta,{expectedVersion:0},async()=>({runs:++executions}));
  assert.deepEqual(await run(),{runs:1});assert.deepEqual(await run(),{runs:1});assert.equal(executions,1);
  await assert.rejects(appointmentCommand(f.pool,actor,"reject",f.id,meta,{expectedVersion:1},async()=>({})),statusIs(409));f.revoke();await assert.rejects(run(),statusIs(403));
  assert.equal(executions,1);assert.ok(f.calls.some(x=>x.includes("pg_advisory_xact_lock")));
});
test("EDA Appointment missing scopes roles and owners deny before lifecycle effects",async()=>{
  const f=fixture();await assert.rejects(f.module().reject(f.actor("read"),f.id,f.meta(),{expectedVersion:0,reason:"declined"}),statusIs(403));assert.equal(f.calls.length,0);
  f.state().row.status="approved";await assert.rejects(f.module().cancel(f.actor("cancel","patient"),f.id,f.meta(),{expectedVersion:0,reason:"cancel"}),statusIs(503));
  assert.equal(f.state().row.status,"approved");assert.equal(f.state().events.length,0);assert.equal(f.state().commands.size,0);
  assert.equal(f.calls.filter(x=>x.startsWith("UPDATE appointments")).length,0);
});
test("EDA Appointment rejection atomically commits true prior state command and one audit intent",async()=>{
  const f=fixture(),meta=f.meta(),actor=f.actor("reject");const result=await f.module().reject(actor,f.id,meta,{expectedVersion:0,reason:"declined"});
  assert.equal(result.status,"rejected");assert.equal(f.state().logs[0]![2],"pending");
  assert.equal(f.state().events.filter(e=>e.eventType==="vital.audit.requested").length,1);
  await f.module().reject(actor,f.id,meta,{expectedVersion:0,reason:"declined"});assert.equal(f.state().logs.length,1);
  const notices=f.state().events.filter(e=>e.eventType==="vital.notification.requested");
  assert.equal(notices.length,1);
  assert.equal(notices[0]!.data.template,"appointment_rejected");
  assert.equal(notices[0]!.data.recipientAuthId,f.patientAuthId);
  for(const event of f.state().events)assert.doesNotMatch(JSON.stringify(event),/declined/);
});
test("EDA Appointment outbox failure rolls back lifecycle logs and command journal",async()=>{
  const f=fixture();f.fail();await assert.rejects(f.module().reject(f.actor("reject"),f.id,f.meta(),{expectedVersion:0,reason:"declined"}),/OUTBOX_TEST_FAILURE/);
  assert.equal(f.state().row.status,"pending");assert.equal(f.state().row.version,0);assert.equal(f.state().logs.length,0);assert.equal(f.state().commands.size,0);
});
test("EDA Appointment preparation gates EHR work and forged commit receipts preserve pending state",async()=>{
  const f=fixture(),workflowId=randomUUID();const prepare={workflowId,appointmentId:f.id,expectedVersion:0,kind:"approve",meetingUrl:'https://meet.google.com/abc-defg-hij'};
  await assert.rejects(f.module().prepareWorkflow(f.actor("workflow.prepare"),f.meta(),prepare),statusIs(503));assert.equal(f.state().workflows.size,0);
  const prepared=await f.module(true).prepareWorkflow(f.actor("workflow.prepare"),f.meta(),prepare);
  await f.module(true).startExternal(f.actor("workflow.external-start","doctor",workflowId),workflowId,f.meta(),{inputHash:prepared.inputHash});
  await assert.rejects(f.module(true).commitWorkflow(f.actor("workflow.commit","doctor",workflowId),workflowId,f.meta(),
    {inputHash:prepared.inputHash,receipt:{ehrPatientId:f.patientId,ehrCaseId:randomUUID(),externalSystemRef:"vital:appointment:"+f.id,requestHash:"b".repeat(64)}}),statusIs(409));
  assert.equal(f.state().row.status,"pending");assert.ok(f.state().workflows.get(workflowId)!.externalStartedAt);assert.equal(f.effects.length,0);
});
test("EDA Appointment verified EHR approval commits once and completed replay does not repeat external lookup",async()=>{
  const f=fixture(),workflowId=randomUUID(),caseId=randomUUID();let lookups=0;
  const module=createAppointmentModule(f.pool,{...f.owners,ehrRecovery:async()=>{lookups++;return{caseId,patientId:f.patientId,doctorAuthId:f.state().row.doctorAuthId,externalSystemRef:'vital:appointment:'+f.id};}},()=>f.now);
  const prepared=await module.prepareWorkflow(f.actor('workflow.prepare'),f.meta(),{workflowId,appointmentId:f.id,expectedVersion:0,kind:'approve',meetingUrl:'https://meet.google.com/abc-defg-hij'});
  await module.startExternal(f.actor('workflow.external-start','doctor',workflowId),workflowId,f.meta(),{inputHash:prepared.inputHash});
  const actor=f.actor('workflow.commit','doctor',workflowId),meta=f.meta(),input={inputHash:prepared.inputHash,
    receipt:{ehrPatientId:f.patientId,ehrCaseId:caseId,externalSystemRef:'vital:appointment:'+f.id,requestHash:prepared.inputHash}};
  const first=await module.commitWorkflow(actor,workflowId,meta,input);assert.equal(first.status,'approved');assert.equal(first.checkoutWarning,'CHECKOUT_PREPARATION_PENDING');
  assert.deepEqual(await module.commitWorkflow(actor,workflowId,meta,input),first);assert.equal(lookups,1);assert.equal(f.state().logs.length,1);
  await assert.rejects(module.commitWorkflow(actor,workflowId,{...meta,requestHash:'b'.repeat(64)},input),statusIs(409));assert.equal(lookups,1);
});
test("EDA Appointment duplicate acknowledgement with a new command does not extend deadlines or emit another audit",async()=>{
  const f=fixture();f.state().row.status='confirmed';f.state().row.scheduledAt=new Date(f.now-60000);
  const module=f.module(true);const first=await module.complete(f.actor('complete'),f.id,f.meta(),{expectedVersion:0});
  const deadline=f.state().row.completionDeadlineAt!.toISOString();const events=f.state().events.length;
  const second=await module.complete(f.actor('complete'),f.id,f.meta(),{expectedVersion:first.version});
  assert.equal(second.version,first.version);assert.equal(f.state().row.completionDeadlineAt!.toISOString(),deadline);assert.equal(f.state().events.length,events);
});
test("EDA Appointment source cancellation resolves proposals without consuming accepted counters",async()=>{
  const f=fixture();const proposal={...f.state().row,id:randomUUID(),sourceAppointmentId:f.id,status:'pending_patient_confirmation',version:1};
  const queries:Array<{sql:string;args:unknown[]}>=[];
  const tx={query:async(sql:string,args:unknown[]=[])=>{queries.push({sql,args});if(sql.includes('SELECT a.*'))return{rows:[proposal],rowCount:1};
    if(sql.startsWith('UPDATE appointments SET status='))return{rows:[{version:2}],rowCount:1};return{rows:[],rowCount:1};}};
  await resolveOpenProposals(tx as any,f.state().row,f.actor('cancel'),randomUUID(),randomUUID(),'source_cancelled');
  assert.equal(queries.find(query=>query.sql.startsWith('UPDATE appointments SET status='))?.args[1],'rejected');
  assert.equal(queries.find(query=>query.sql.includes('INSERT INTO appointment_logs'))?.args[2],'pending_patient_confirmation');
  assert.ok(queries.every(query=>!query.sql.includes('RescheduleCount')));
});
test("EDA Appointment completion blocks proposals and stale financial authorization",async()=>{
  const f=fixture();f.state().row.status="confirmed";f.state().row.scheduledAt=new Date(f.now-60000);f.proposal();
  await assert.rejects(f.module(true).complete(f.actor("complete"),f.id,f.meta(),{expectedVersion:0}),statusIs(409));assert.equal(f.effects.length,0);assert.equal(f.state().row.doctorConfirmedAt,null);
  const g=fixture();g.state().row.status="confirmed";g.state().row.scheduledAt=new Date(g.now-60000);
  const owners={...g.owners,financial:{verifyPaid:async()=>{throw new DomainError(409,"PAYMENT_AUTHORIZATION_STALE","Stale.");}}};
  await assert.rejects(createAppointmentModule(g.pool,owners,()=>g.now).complete(g.actor("complete"),g.id,g.meta(),{expectedVersion:0}),statusIs(409));assert.equal(g.state().row.doctorConfirmedAt,null);
});
test("EDA Appointment calendar checks committed occupancy and holds through one lock boundary",async()=>{
  const f=fixture();await assertCalendarAvailable(f.tx as any,randomUUID(),new Date(f.now+60000),new Date(f.now+120000));
  assert.ok(f.calls.some(x=>x.includes("status IN ('approved','confirmed')")));assert.ok(f.calls.some(x=>x.includes('"leaseUntil">CURRENT_TIMESTAMP')));
});
test("EDA Appointment runtime and maintenance fail closed without activating unextracted owners",async()=>{
  const f=fixture();assert.equal(appointmentRuntime({corePool:f.pool,integrationsPool:f.pool},undefined,{}),undefined);
  assert.throws(()=>appointmentRuntime({corePool:f.pool,integrationsPool:f.pool},undefined,{VITAL_EDA_APPOINTMENT_MAINTENANCE_ENABLED:"true"}));
  const maintenance=createAppointmentMaintenance(f.pool,{},undefined);assert.deepEqual(await maintenance.lifecycle(),{processed:0,blocked:"RECORDS_OWNER_UNAVAILABLE"});assert.equal(await maintenance.deliverBilling(),0);
  assert.equal(f.calls.length,0);
});
test("EDA Appointment maintenance expires proposals into existing terminal status without consuming quotas",async()=>{
  const f=fixture();f.state().row.status='pending_patient_confirmation';f.state().row.sourceAppointmentId=randomUUID();
  f.state().row.scheduledAt=new Date(f.now-7200000);f.state().row.proposedEndAt=new Date(f.now-3600000);
  assert.equal((await createAppointmentMaintenance(f.pool,f.owners,undefined,()=>f.now).lifecycle()).processed,1);
  assert.equal(f.state().row.status,'rejected');assert.equal(f.state().row.patientRescheduleCount,0);
  assert.equal(f.state().logs[0]![2],'pending_patient_confirmation');assert.equal(f.state().logs[0]![3],'rejected');
  assert.equal(f.state().events.filter(event=>event.eventType==='vital.audit.requested').length,1);
});
test("EDA Appointment maintenance records quoted expiry with distinct actor and operation parameters",async()=>{
  const f=fixture();f.quote();f.state().row.status='pending_patient_confirmation';f.state().row.sourceAppointmentId=randomUUID();
  f.state().row.scheduledAt=new Date(f.now-7200000);f.state().row.proposedEndAt=new Date(f.now-3600000);
  assert.equal((await createAppointmentMaintenance(f.pool,f.owners,undefined,()=>f.now).lifecycle()).processed,1);
  assert.equal(f.billingInserts.length,1);const {sql,args}=f.billingInserts[0]!;
  assert.match(sql,/VALUES\(\$1,\$2,\$3,\$4,\$5,\$6,\$7,\$8,\$9/);
  assert.equal(args[5],args[6]);assert.match(String(args[6]),/^[0-9a-f-]{36}$/i);
  assert.equal(args[8],'expire');assert.equal(f.state().events.filter(event=>event.eventType==='vital.audit.requested').length,1);
});
test("EDA Appointment automatic completion rechecks unresolved proposals rather than completing a stale selection",async()=>{
  const f=fixture();f.state().row.status='confirmed';f.state().row.doctorConfirmedAt=new Date(f.now-3*86400000);f.state().row.scheduledAt=new Date(f.now-3*86400000);f.state().row.proposedEndAt=new Date(f.now-2*86400000);f.proposal();
  assert.equal((await createAppointmentMaintenance(f.pool,f.owners,undefined,()=>f.now).lifecycle()).processed,0);
  assert.equal(f.state().row.status,'confirmed');assert.equal(f.state().events.length,0);assert.equal(f.effects.length,0);
});
test('EDA Appointment late first acknowledgement cannot reopen an expired fallback paperwork window',async()=>{
  for(const role of ['patient','doctor'] as const){const f=fixture();f.state().row.status='confirmed';f.state().row.scheduledAt=new Date(f.now-3*86400000);f.state().row.proposedEndAt=new Date(f.now-2*86400000);
    await assert.rejects(f.module(true).complete(f.actor('complete',role),f.id,f.meta(),{expectedVersion:0}),error=>error instanceof DomainError&&error.code===(role==='patient'?'APPOINTMENT_DOCTOR_CONFIRMATION_REQUIRED':'APPOINTMENT_COMPLETION_DEADLINE'));
    assert.equal(f.state().row.completionDeadlineAt,null);assert.equal(f.state().row.doctorConfirmedAt,null);assert.equal(f.state().row.patientConfirmedAt,null);assert.equal(f.state().events.length,0);}
});

// Published slots are authoritative for patient proposals, including historical custom sources.
test('patient reschedule requires published slot and rejects free time before any transaction', async()=>{
 const f=fixture();
 for(const body of [{expectedVersion:0,reason:'Test'}, {expectedVersion:0,reason:'Test',slotDate:'2099-01-02',startTime:'10:00',endTime:'11:00'}, {expectedVersion:0,reason:'Test',scheduleSlotId:f.scheduleSlotId,startTime:'12:00'}]) {
  await assert.rejects(f.module().propose(f.actor('reschedule','patient'),f.id,f.meta(),body));
 }
 assert.equal(f.calls.length,0);
});
test('patient published reschedule binds overnight slot while retaining original custom history and counters',async()=>{
 const f=fixture();f.state().row.status='confirmed';const original=structuredClone(f.state().row);
 const result=await f.module().propose(f.actor('reschedule','patient'),f.id,f.meta(),{expectedVersion:0,reason:'Test',scheduleSlotId:f.scheduleSlotId});
 const next=f.state().proposals.get(result.id)!;
 assert.equal(next.scheduleSlotId,f.scheduleSlotId);
 assert.equal(next.scheduledAt.toISOString(),'2099-01-02T15:45:00.000Z');
 assert.equal(next.proposedEndAt!.toISOString(),'2099-01-02T17:00:00.000Z');
 assert.deepEqual(f.state().row,original);
 assert.ok(f.calls.findIndex(s=>s.includes('appointment-calendar:')||s.includes('pg_advisory_xact_lock'))<f.calls.findIndex(s=>s.startsWith('SELECT * FROM schedules')));
});
for(const scenario of ['unpublished','other doctor','incompatible','past','occupied'] as const)test('patient slot rejects '+scenario+' before appointment writes',async()=>{
 const f=fixture();f.state().row.status='confirmed';
 if(scenario==='unpublished')f.slot.isPublished=false;
 if(scenario==='other doctor')f.slot.doctorId=randomUUID();
 if(scenario==='incompatible')f.slot.consultationType='in_person';
 if(scenario==='past')f.slot.slotDate=new Date('2000-01-01');
 if(scenario==='occupied')f.occupy();
 await assert.rejects(f.module().propose(f.actor('reschedule','patient'),f.id,f.meta(),{expectedVersion:0,reason:'Test',scheduleSlotId:f.scheduleSlotId}));
 assert.ok(!f.calls.some(sql=>sql.startsWith('INSERT INTO appointments')));
});

function bookingFixture(f:ReturnType<typeof fixture>) {return {
 scheduleSlotId:f.scheduleSlotId,doctorId:f.slot.doctorId,consultationType:'virtual',ehrPatientId:f.patientId,consentVersion:'appointment-sharing-v1',consentAccepted:true,chiefComplaint:"Headache",
 emergencyContact:{fullName:'Test Contact',relationship:'Sibling',phoneNumber:'09123456789'},
 opqrst:{version:1,symptomStartedAt:null,symptomStartedApprox:'Fictional test',onsetType:'UNKNOWN',aggravatingFactors:'',relievingFactors:'',symptomQuality:['Aching'],symptomQualityOther:null,symptomLocation:{kind:'GENERALIZED',partId:null,label:'Whole body / Generalized'},radiates:'NO',radiationLocation:null,severity:1,timingPattern:'UNKNOWN',episodeDurationValue:null,episodeDurationUnit:null,progression:'UNKNOWN',associatedSymptoms:'',additionalNotes:''}
};}
test('patient booking derives the full doctor slot duration and replays once with intake preserved',async()=>{
 const f=fixture(),body=bookingFixture(f),meta=f.meta(),actor=f.actor('book','patient',f.patientAuthId);
 const result=await f.module().book(actor,meta,body);const booked=f.state().proposals.get(result.id)!;
 assert.equal(booked.scheduleSlotId,f.scheduleSlotId);assert.equal(booked.proposedEndAt!.getTime()-booked.scheduledAt.getTime(),75*60000);
 const count=f.calls.filter(s=>s.startsWith('INSERT INTO appointments')).length;
 assert.deepEqual(await f.module().book(actor,meta,body),result);assert.equal(f.calls.filter(s=>s.startsWith('INSERT INTO appointments')).length,count);
 const notices=f.state().events.filter(e=>e.eventType==='vital.notification.requested');
 assert.equal(notices.length,1);
 assert.equal(notices[0]!.data.template,'appointment_requested');
 assert.equal(notices[0]!.data.recipientAuthId,booked.doctorAuthId);
 assert.equal(notices[0]!.data.appointmentId,result.id);
 assert.ok(f.calls.some(s=>s.startsWith('INSERT INTO pre_consultations')));assert.ok(f.calls.some(s=>s.startsWith('INSERT INTO consent_records')));
});
test('patient booking denies missing slot custom overrides and mismatched doctor',async()=>{
 const f=fixture(),body=bookingFixture(f),actor=f.actor('book','patient',f.patientAuthId);
 const custom={...body,scheduleSlotId:undefined};
 for(const input of [custom,{...body,startTime:'10:00'},{...body,slotDate:'2099-01-01'},{...body,doctorId:randomUUID()}])await assert.rejects(f.module().book(actor,f.meta(),input));
 assert.ok(!f.calls.some(s=>s.startsWith('INSERT INTO appointments')));
});

test('face-to-face acceptance confirms without external owners and stores an encrypted booking snapshot once',async()=>{
  const f=fixture();f.state().row.consultationType='in_person';
  const module=createAppointmentModule(f.pool,{bookingNames:f.owners.bookingNames},()=>f.now);
  const meta=f.meta(),actor=f.actor('approve');
  const input={expectedVersion:0};
  const result=await module.approveInPerson(actor,f.id,meta,input);
  assert.equal(result.status,'confirmed');
  assert.equal(result.operationStatus,'completed');
  assert.equal(f.state().row.ehrCaseId,null);
  assert.equal(f.state().bookingSnapshots.size,1);
  assert.doesNotMatch(JSON.stringify([...f.state().bookingSnapshots.values()]),/Synthetic Patient|Synthetic Doctor/);
  assert.deepEqual(await module.approveInPerson(actor,f.id,meta,input),result);
  assert.equal(f.state().bookingSnapshots.size,1);
  assert.equal(f.effects.length,0);
  assert.equal(f.billingInserts.length,0);
  assert.ok(!f.calls.some(sql=>/INSERT INTO (appointment_workflows|consultations|appointment_billing_intents)/.test(sql)));
});

test('face-to-face acceptance preserves version, conflict and atomic rollback protection',async()=>{
  for(const scenario of ['stale','conflict','outbox']){
    const f=fixture();f.state().row.consultationType='in_person';
    if(scenario==='conflict')f.conflict();
    if(scenario==='outbox')f.fail();
    const module=createAppointmentModule(f.pool,{bookingNames:f.owners.bookingNames},()=>f.now);
    await assert.rejects(module.approveInPerson(f.actor('approve'),f.id,f.meta(),{expectedVersion:scenario==='stale'?9:0}));
    assert.equal(f.state().row.status,'pending');
    assert.equal(f.state().bookingSnapshots.size,0);
  }
});

test('face-to-face outcome is doctor-only, time bounded, terminal and replay safe',async()=>{
  for(const kind of ['complete','no-show'] as const){
    for(const scenario of ['success','patient','early','proposal']){
      const f=fixture();Object.assign(f.state().row,{consultationType:'in_person',status:'confirmed',
        scheduledAt:new Date(f.now-3600000),proposedEndAt:new Date(f.now-1)});
      if(scenario==='early')Object.assign(f.state().row,{scheduledAt:new Date(f.now+3600000),proposedEndAt:new Date(f.now+7200000)});
      if(scenario==='proposal')f.proposal();
      const actor=f.actor(kind,scenario==='patient'?'patient':'doctor'),meta=f.meta(),input={expectedVersion:0};
      const invoke=()=>kind==='complete'?f.module().complete(actor,f.id,meta,input):f.module().noShow(actor,f.id,meta,input);
      if(scenario!=='success'){await assert.rejects(invoke());assert.equal(f.state().row.status,'confirmed');continue;}
      const result=await invoke();
      assert.equal(result.status,kind==='complete'?'completed':'no_show');
      assert.deepEqual(await invoke(),result);
      assert.equal(f.state().row.patientConfirmedAt,null);
      assert.equal(f.billingInserts.length,0);
      assert.equal(f.effects.length,0);
    }
  }
});

test('face-to-face No-Show waits for the overnight end rather than the start',async()=>{
  const f=fixture(),interval=slotInterval('2026-11-17','23:00','01:00');
  Object.assign(f.state().row,{consultationType:'in_person',status:'confirmed',scheduledAt:interval.startsAt,proposedEndAt:interval.endsAt,slotEndsAt:interval.endsAt});
  const module=createAppointmentModule(f.pool,{},()=>interval.startsAt.getTime()+3600000);
  await assert.rejects(module.noShow(f.actor('no-show'),f.id,f.meta(),{expectedVersion:0}));
  assert.equal(f.state().row.status,'confirmed');
});

test('face-to-face reschedule commits locally, replaces acknowledgment, consumes one quota and replays once',async()=>{
  for(const role of ['doctor','patient'] as const){
    const f=fixture();Object.assign(f.state().row,{consultationType:'in_person',status:'confirmed'});
    const original=structuredClone(f.state().row);
    const proposal=await f.module().propose(f.actor('reschedule',role),f.id,f.meta(),{
      expectedVersion:0,reason:'New date',...(role==='patient'?{scheduleSlotId:f.scheduleSlotId}:{slotDate:'2099-01-02',startTime:'09:00',endTime:'10:00'}),
    });
    const next=f.state().proposals.get(proposal.id)!;
    next.proposalRole=role;
    const acceptingRole=role==='patient'?'doctor':'patient';
    const saga=createAppointmentSaga(f.pool,{bookingNames:f.owners.bookingNames},()=>f.now);
    const actor=f.actor('accept-reschedule',acceptingRole,proposal.id),meta=f.meta();
    const body={expectedVersion:next.version,expectedSourceVersion:original.version};
    const result=await saga.accept(actor,proposal.id,meta,body);
    assert.equal(result.operationStatus,'completed');
    assert.equal(f.state().row.status,'rescheduled');
    assert.equal(next.status,'confirmed');
    assert.equal(next.patientRescheduleCount,role==='patient'?1:0);
    assert.equal(next.doctorRescheduleCount,role==='doctor'?1:0);
    assert.ok(f.state().bookingSnapshots.has(proposal.id));
    assert.deepEqual(await saga.accept(actor,proposal.id,meta,body),result);
    assert.ok(!f.calls.some(sql=>sql.startsWith('INSERT INTO saga_operations')||sql.startsWith('INSERT INTO slot_reservations')));
  }
});

test('face-to-face acknowledgment is limited to its parties and PDF rendering retries preserve the accepted booking',async()=>{
  const f=fixture();f.state().row.consultationType='in_person';
  await createAppointmentModule(f.pool,{bookingNames:f.owners.bookingNames},()=>f.now)
    .approveInPerson(f.actor('approve'),f.id,f.meta(),{expectedVersion:0});
  const fonts={regularPath:'C:/Windows/Fonts/arial.ttf',boldPath:'C:/Windows/Fonts/arialbd.ttf'};
  const reader=createBookingAcknowledgments(f.pool,fonts);
  const doctor=f.actor('booking-acknowledgment.read');
  const patient=f.actor('booking-acknowledgment.read','patient');
  assert.equal((await reader(patient,f.id)).appointmentId,f.id);
  assert.equal((await reader(doctor,f.id)).status,'confirmed');
  await assert.rejects(reader({...doctor,authId:randomUUID()},f.id),statusIs(403));
  await assert.rejects(createBookingAcknowledgments(f.pool,{regularPath:'missing-font',boldPath:'missing-font'})(doctor,f.id,true));
  assert.equal(f.state().row.status,'confirmed');
  if(existsSync(fonts.regularPath)&&existsSync(fonts.boldPath)){
    const file=await reader(patient,f.id,true);
    assert.match(Buffer.from(String(file.base64),'base64').toString('ascii',0,8),/^%PDF/);
    assert.equal(String(file.sha256).length,64);
  }
});

test('face-to-face completion never becomes automatic after the virtual paperwork deadline',()=>{
  const f=fixture();Object.assign(f.state().row,{consultationType:'in_person',status:'confirmed',proposedEndAt:new Date(f.now-2*86400000)});
  assert.equal(completionDue(f.state().row,f.now),false);
});

test('pending face-to-face read reveals its mode for acceptance while keeping patient identity masked',async()=>{
  const f=fixture();f.state().row.consultationType='in_person';
  const row=await f.module().read(f.actor('read'),f.id);
  assert.equal(row.consultationType,'in_person');
  assert.equal(row.patientId,null);
  assert.equal(row.access.identityUnlocked,false);
});


test('virtual completion checks diagnosis before local freeze and enqueues closure in its transaction',async()=>{
  const f=fixture();Object.assign(f.state().row,{status:'confirmed',scheduledAt:new Date(f.now-1000),patientConfirmedAt:new Date(f.now-500),ehrCaseId:randomUUID()});
  const order:string[]=[];
  const lifecycle={ready:async()=>{order.push('diagnosis');return randomUUID();},enqueue:async(tx:unknown,row:AppointmentRow)=>{assert.equal(tx,f.tx);assert.equal(row.status,'completed');order.push('closure_intent');}} as unknown as import('../src/eda/modules/appointment/ehr-lifecycle.js').EhrLifecycle;
  const owners={...f.owners,ehrLifecycle:lifecycle,records:{...f.owners.records,beforeDoctorAcknowledgement:async()=>{order.push('freeze');}}};
  const result=await createAppointmentModule(f.pool,owners,()=>f.now).complete(f.actor('complete'),f.id,f.meta(),{expectedVersion:0});
  assert.equal(result.status,'completed');assert.deepEqual(order,['diagnosis','freeze','closure_intent']);
});
test('missing virtual final diagnosis leaves appointment and completion events unchanged',async()=>{
  const f=fixture();Object.assign(f.state().row,{status:'confirmed',scheduledAt:new Date(f.now-1000)});const before=structuredClone(f.state());
  const ehrLifecycle={ready:async()=>{throw new DomainError(409,'EHR_FINAL_DIAGNOSIS_REQUIRED','Required');}} as unknown as import('../src/eda/modules/appointment/ehr-lifecycle.js').EhrLifecycle;
  await assert.rejects(createAppointmentModule(f.pool,{...f.owners,ehrLifecycle},()=>f.now).complete(f.actor('complete'),f.id,f.meta(),{expectedVersion:0}),{code:'EHR_FINAL_DIAGNOSIS_REQUIRED'});
  assert.deepEqual(f.state(),before);assert.deepEqual(f.effects,[]);
});

test('patient cannot acknowledge before doctor confirmation and rejection changes no clinical state',async()=>{
  const f=fixture();Object.assign(f.state().row,{status:'confirmed',scheduledAt:new Date(f.now-1000)});
  const before=structuredClone(f.state());let calls=0;
  const ehrLifecycle={ready:async()=>{calls++;}} as unknown as import('../src/eda/modules/appointment/ehr-lifecycle.js').EhrLifecycle;
  await assert.rejects(createAppointmentModule(f.pool,{...f.owners,ehrLifecycle},()=>f.now).complete(f.actor('complete','patient'),f.id,f.meta(),{expectedVersion:0}),{code:'APPOINTMENT_DOCTOR_CONFIRMATION_REQUIRED'});
  assert.deepEqual(f.state(),before);assert.equal(calls,0);assert.deepEqual(f.effects,[]);
});

test('doctor then patient completes once while legacy early acknowledgments remain valid',async()=>{
 for(const legacy of [false,true]){
  const f=fixture();Object.assign(f.state().row,{status:'confirmed',scheduledAt:new Date(f.now-1000),patientConfirmedAt:legacy?new Date(f.now-500):null});
  const module=f.module(true);const doctor=await module.complete(f.actor('complete'),f.id,f.meta(),{expectedVersion:0});
  if(legacy){assert.equal(doctor.status,'completed');continue;}
  assert.equal(doctor.status,'confirmed');assert.ok(f.state().row.doctorConfirmedAt);assert.equal(f.state().row.patientConfirmedAt,null);
  const meta=f.meta(),actor=f.actor('complete','patient'),input={expectedVersion:doctor.version};
  const result=await module.complete(actor,f.id,meta,input);assert.equal(result.status,'completed');
  const saved=structuredClone(f.state());assert.deepEqual(await module.complete(actor,f.id,meta,input),result);assert.deepEqual(f.state(),saved);
  await assert.rejects(module.complete(actor,f.id,meta,{expectedVersion:result.version}),{code:'COMMAND_REPLAY_CONFLICT'});
 }
});

test('automatic completion requires doctor confirmation at the unchanged deadline',()=>{
 const f=fixture();Object.assign(f.state().row,{status:'confirmed',completionDeadlineAt:new Date(f.now-1)});
 assert.equal(completionDue(f.state().row,f.now),false);f.state().row.doctorConfirmedAt=new Date(f.now-1000);
 assert.equal(completionDue(f.state().row,f.now),true);assert.equal(completionDue(f.state().row,f.now-2),false);
});


test('new patient bookings require a complaint in both modes before any database or integration calls',async()=>{
 for(const consultationType of ['virtual','in_person'])for(const chiefComplaint of [null,undefined,'','   ','x'.repeat(2001)]){
  const f=fixture();await assert.rejects(f.module().book(f.actor('book','patient',f.patientAuthId),f.meta(),{...bookingFixture(f),consultationType,chiefComplaint}));
  assert.equal(f.calls.length,0);assert.equal(f.effects.length,0);
 }
});


test('blank legacy pending requests cannot prepare virtual EHR or confirm F2F bookings',async()=>{
 for(const mode of ['virtual','in_person']){
  const f=fixture();f.blankComplaint();f.state().row.consultationType=mode;
  const operation=mode==='virtual'
   ? f.module(true).prepareWorkflow(f.actor('workflow.prepare'),f.meta(),{workflowId:randomUUID(),appointmentId:f.id,expectedVersion:0,kind:'approve',meetingProvider:'gmeet',meetingUrl:'https://meet.google.com/abc-defg-hij'})
   : f.module(true).approveInPerson(f.actor('approve'),f.id,f.meta(),{expectedVersion:0});
  await assert.rejects(operation,{code:'APPOINTMENT_CHIEF_COMPLAINT_REQUIRED'});
  assert.equal(f.state().row.status,'pending');assert.equal(f.state().row.version,0);assert.equal(f.effects.length,0);
  assert.equal(f.state().workflows.size,0);
 }
});


test('already-started legacy EHR operations retain approved-handoff receipt recovery',async()=>{
 const f=fixture(),workflowId=randomUUID(),caseId=randomUUID();let recoveries=0;
 const module=createAppointmentModule(f.pool,{...f.owners,ehrRecovery:async()=>{recoveries++;return{caseId,patientId:f.patientId,doctorAuthId:f.state().row.doctorAuthId,externalSystemRef:'vital:appointment:'+f.id};}},()=>f.now);
 const prepared=await module.prepareWorkflow(f.actor('workflow.prepare'),f.meta(),{workflowId,appointmentId:f.id,expectedVersion:0,kind:'approve',meetingUrl:'https://meet.google.com/abc-defg-hij'});
 await module.startExternal(f.actor('workflow.external-start','doctor',workflowId),workflowId,f.meta(),{inputHash:prepared.inputHash});
 f.blankComplaint();
 const recovered=await module.workflow(f.actor('workflow.read','doctor',workflowId),workflowId);
 assert.equal(recovered.receipt.ehrCaseId,caseId);assert.equal(recoveries,1);assert.equal(f.state().row.status,'pending');
});


test('invalid appointment preserves its status log and domain fact without a dedicated audit intent',async()=>{
 const f=fixture();await appointmentTransition(f.tx as never,f.state().row,'invalid',f.actor('complete'),f.meta().operationId,randomUUID());
 assert.equal(f.state().row.status,'invalid');assert.ok(f.calls.some(sql=>sql.includes('INSERT INTO appointment_logs')));
 assert.ok(f.state().events.some(event=>event.eventType==='vital.appointment.invalid'));
 assert.ok(f.state().events.every(event=>event.eventType!=='vital.audit.requested'));
});

test('appeal submission retains TRACE delivery and its domain fact without a dedicated audit intent',async()=>{
 const f=fixture(),prior=process.env.VITAL_TRACE_DISPUTES_ENABLED;process.env.VITAL_TRACE_DISPUTES_ENABLED='true';
 Object.assign(f.state().row,{status:'confirmed',scheduledAt:new Date(f.now-60000),completionDeadlineAt:new Date(f.now+3600000)});
 const queries:string[]=[],base=f.tx.query.bind(f.tx);
 const query=async(sql:string,args:unknown[]=[])=>{queries.push(sql);
  if(sql.startsWith('SELECT * FROM appointment_disputes')||sql.startsWith('SELECT * FROM trace_dispute_evidence')||sql.startsWith('INSERT INTO appointment_disputes')||sql.startsWith('UPDATE trace_dispute_evidence')||sql.startsWith('INSERT INTO trace_dispute_deliveries'))return{rows:[],rowCount:1};
  if(sql.includes("SET status='in_review'")){f.state().row.status='in_review';f.state().row.version++;return{rows:[],rowCount:1};}
  return base(sql,args);
 };
 const pool={query,connect:async()=>({query,release(){}})} as unknown as Pool;
 try{
  const result=await submitNativeDispute(pool,f.actor('appeal','patient'),f.id,f.meta(),{subject:'Synthetic appeal',description:'Synthetic appointment issue',complaint_type:'other',expectedVersion:0},()=>f.now);
  assert.equal(result.status,'in_review');assert.ok(queries.some(sql=>sql.includes('INSERT INTO trace_dispute_deliveries')));
  assert.ok(f.state().events.some(event=>event.eventType==='vital.appointment.appeal_started'));
  assert.ok(f.state().events.every(event=>event.eventType!=='vital.audit.requested'));
 }finally{if(prior===undefined)delete process.env.VITAL_TRACE_DISPUTES_ENABLED;else process.env.VITAL_TRACE_DISPUTES_ENABLED=prior;}
});


function disputeFixture(){
 const f=fixture();let now=f.now;
 Object.assign(f.state().row,{status:'confirmed',scheduledAt:new Date(now-15*60000),completionDeadlineAt:new Date(now+48*3600000),reviewHold:false});
 let report:any=null;const inbox=new Map<string,any>(),responses:any[]=[],timeouts:any[]=[],reviews:any[]=[],deliveries:any[]=[];
 const base=f.tx.query.bind(f.tx);
 const query=async(sql:string,args:unknown[]=[])=>{
  if(sql.startsWith('SELECT * FROM appointment_disputes'))return{rows:report?[structuredClone(report)]:[],rowCount:report?1:0};
  if(sql.startsWith('SELECT ad.*'))return{rows:report?[{...report,...(responses.find(r=>r.decisionId===report.decisionId)?{responseOperationId:responses.find(r=>r.decisionId===report.decisionId).id,responseStatus:responses.find(r=>r.decisionId===report.decisionId).status}:{})}]:[],rowCount:1};
  if(sql.startsWith('SELECT * FROM trace_dispute_evidence'))return{rows:[],rowCount:0};
  if(sql.startsWith('INSERT INTO appointment_disputes')){report={id:args[0],appointmentId:args[1],stage:1,subject:args[2],category:args[3],reporterAuthId:args[5],originalStatus:args[6],originalCompletionDeadlineAt:args[7],stateVersion:0,deliveryStatus:'pending',decisionId:null,traceCaseId:null,traceTicketId:null,rejectionReason:null,resolutionAvailableAt:null,acknowledgmentDeadlineAt:null,outcomeAppliedDecisionId:null};return{rows:[],rowCount:1};}
  if(sql.startsWith('UPDATE trace_dispute_evidence'))return{rows:[],rowCount:0};
  if(sql.startsWith('INSERT INTO trace_dispute_deliveries')){deliveries.push(args);return{rows:[],rowCount:1};}
  if(sql.includes("SET status='in_review'")){Object.assign(f.state().row,{status:'in_review',reviewHold:true});return{rows:[],rowCount:1};}
  if(sql.startsWith('SELECT * FROM trace_dispute_inbox'))return{rows:inbox.has(String(args[0]))?[inbox.get(String(args[0]))]:[],rowCount:0};
  if(sql.startsWith('INSERT INTO trace_dispute_inbox')){inbox.set(String(args[0]),{hash:args[2],result:JSON.parse(String(args[3]))});return{rows:[],rowCount:1};}
  if(sql.startsWith('INSERT INTO trace_dispute_reviews')){reviews.push(args);return{rows:[],rowCount:1};}
  if(sql.startsWith('SELECT * FROM trace_dispute_responses'))return{rows:responses.filter(r=>r.decisionId===args[1]),rowCount:0};
  if(sql.startsWith('SELECT id FROM trace_dispute_responses'))return{rows:responses.filter(r=>r.decisionId===args[1]),rowCount:0};
  if(sql.startsWith('INSERT INTO trace_dispute_responses')){responses.push({id:args[0],reportId:args[1],decisionId:args[2],action:args[3],reason:args[4],acceptedAt:args[5],status:'pending'});return{rows:[],rowCount:1};}
  if(sql.startsWith('UPDATE trace_dispute_responses')){responses.forEach(r=>{if(r.status==='pending')r.status='completed';});return{rows:[],rowCount:1};}
  if(sql.startsWith('SELECT id FROM trace_dispute_timeouts')||sql.startsWith('SELECT id,"confirmedAt" FROM trace_dispute_timeouts'))return{rows:timeouts.filter(r=>r.decisionId===args[1]),rowCount:0};
  if(sql.startsWith('INSERT INTO trace_dispute_timeouts')){if(!timeouts.some(r=>r.decisionId===args[2]))timeouts.push({id:args[0],decisionId:args[2],confirmedAt:new Date(now)});return{rows:[],rowCount:1};}
  if(sql.includes("UPDATE appointments SET status='confirmed'")){Object.assign(f.state().row,{status:'confirmed',reviewHold:false});return{rows:[],rowCount:1};}
  if(sql.includes('UPDATE appointments SET status=$2::"AppointmentStatus","reviewHold"=false')){Object.assign(f.state().row,{status:String(args[1]),reviewHold:false});return{rows:[],rowCount:1};}
  if(sql.includes('UPDATE appointments SET "reviewHold"=false')){Object.assign(f.state().row,{reviewHold:false});return{rows:[],rowCount:1};}
  if(sql.startsWith('UPDATE appointment_disputes SET "rescheduleGranted"')){report.rescheduleGranted=true;return{rows:[],rowCount:1};}
  if(sql.startsWith('UPDATE appointment_disputes SET "outcomeAppliedDecisionId"')){report.outcomeAppliedDecisionId=args[1];return{rows:[],rowCount:1};}
  if(sql.startsWith('UPDATE appointment_disputes SET "faultClassification"')){report.faultClassification=args[1];return{rows:[],rowCount:1};}
  if(sql.startsWith('UPDATE appointment_disputes SET "traceCaseId"')){Object.assign(report,{traceCaseId:args[1],stateVersion:args[2],stage:args[3],rejectionReason:args[4],traceTicketId:args[5],traceTicketNumber:args[6],traceDisputeSeq:args[7],decisionId:args[8],proposedOutcomeTag:args[9],proposedExplanation:args[10],resolutionAvailableAt:args[11],acknowledgmentDeadlineAt:args[12],resolutionMethod:args[13],refundApproved:args[14],refundIssuedAt:args[15],refundReference:args[16],deliveryStatus:'delivered'});return{rows:[],rowCount:1};}
  return base(sql,args);
 };
 const calls:string[]=[];const wrapped=async(sql:string,args:unknown[]=[])=>{calls.push(sql);return query(sql,args);};
 const pool={query:wrapped,connect:async()=>({query:wrapped,release(){}})} as unknown as Pool;
 const meta=()=>f.meta();
 const submit=(category='other',operation=meta())=>submitNativeDispute(pool,f.actor('appeal','patient'),f.id,operation,{subject:'Synthetic report',description:'Synthetic concern for review',complaint_type:category,evidence_ids:[]},()=>now);
 const serviceId=randomUUID();
 const service=()=>({authId:serviceId,role:'service' as const,serviceId:'vital-web' as const,resource:report.id,scopes:['trace-disputes.receive'],correlationId:randomUUID(),isSuperAdmin:false});
 const event=(patch:Partial<NativeEvent>={}):NativeEvent=>({contract_version:1,event_id:randomUUID(),report_id:report.id,case_id:report.traceCaseId??randomUUID(),appointment_id:f.id,state_version:report.stateVersion+1,correlation_id:randomUUID(),occurred_at:new Date(now).toISOString(),stage:3,intake_status:'in_process',decided_by_admin_id:randomUUID(),decided_at:new Date(now).toISOString(),rejection_reason:null,ticket_id:report.traceTicketId??randomUUID(),ticket_number:'TICKET-001',dispute_seq:1,decision_id:report.decisionId,supersedes_decision_id:null,outcome_tag:null,outcome_explanation:null,resolution_method:null,fault_classification:null,refund_approved:false,refund_reference:null,refund_issued_at:null,...patch});
 return{...f,pool,meta,calls,submit,serviceId,event,report:()=>report,responses,timeouts,reviews,deliveries,clock:()=>now,advance:(ms:number)=>{now+=ms;},receive:(e:NativeEvent)=>receiveNativeEvent(pool,service(),e,()=>now,f.owners),timeout:()=>confirmNativeTimeout(pool,service(),{report_id:report.id,case_id:report.traceCaseId,appointment_id:f.id,decision_id:report.decisionId},()=>now),respond:(action:'acknowledge'|'reject',reason?:string)=>respondNativeDispute(pool,f.actor(action==='reject'?'reject-completion':'acknowledge-dispute','patient'),f.id,meta(),{decision_id:report.decisionId,...(reason?{reason}:{})},action,()=>now)};
}
function nativeFlags(t:{after:(fn:()=>void)=>void},serviceId?:string){
 const old=process.env.VITAL_TRACE_DISPUTES_ENABLED,actor=process.env.VITAL_TRACE_SERVICE_ACTOR_ID;
 process.env.VITAL_TRACE_DISPUTES_ENABLED='true';if(serviceId)process.env.VITAL_TRACE_SERVICE_ACTOR_ID=serviceId;
 t.after(()=>{if(old===undefined)delete process.env.VITAL_TRACE_DISPUTES_ENABLED;else process.env.VITAL_TRACE_DISPUTES_ENABLED=old;if(actor===undefined)delete process.env.VITAL_TRACE_SERVICE_ACTOR_ID;else process.env.VITAL_TRACE_SERVICE_ACTOR_ID=actor;});
}

test('doctor absence is read-only until 15 minutes and submission recovers its report',async t=>{
 const f=disputeFixture();nativeFlags(t,f.serviceId);f.advance(-1000);
 const read=await readNativeDispute(f.pool,f.actor('dispute','patient'),f.id,f.clock);
 assert.equal(read.reporting.canReport,true);assert.equal(Date.parse(read.reporting.eligibleAt)-Date.parse(read.reporting.serverNow),1000);
 assert.equal(f.calls.some(sql=>/^(INSERT|UPDATE)/.test(sql)),false);
 await assert.rejects(f.submit('doctor_no_show'),error=>error instanceof DoctorAbsenceTooEarlyError&&Date.parse(error.data.eligibleAt)-Date.parse(error.data.serverNow)===1000);
 assert.equal(f.report(),null);assert.equal(f.deliveries.length,0);assert.equal(f.state().events.length,0);assert.equal((f.state().row as any).reviewHold,false);
 f.advance(1000);const first=await f.submit('doctor_no_show');const again=await f.submit('doctor_no_show');assert.equal(first.reportId,again.reportId);assert.equal(f.deliveries.length,1);
 const other=disputeFixture();other.advance(-1000);await other.submit('technical_failure');assert.ok(other.report());
 const stale=disputeFixture();stale.state().row.status='cancelled';await assert.rejects(stale.submit(),statusIs(409));assert.equal(stale.deliveries.length,0);
 await assert.rejects(readNativeDispute(f.pool,{...f.actor('dispute','patient'),authId:randomUUID()},f.id,f.clock),statusIs(403));
});

test('native dispute snapshots accept direct investigation and validate every completed outcome',async t=>{
 const f=disputeFixture();nativeFlags(t,f.serviceId);await f.submit();
 const direct=f.event();await f.receive(direct);assert.equal(f.report().stage,3);assert.equal((f.state().row as any).reviewHold,true);
 assert.deepEqual(await f.receive(direct),{applied:true});
 assert.deepEqual(await f.receive({...direct,event_id:randomUUID(),state_version:1}),{applied:false,reason:'stale_event'});
 await assert.rejects(f.receive({...direct,outcome_explanation:'Changed reuse'}),statusIs(409));
 for(const outcome of ['complete','invalidate','reschedule'] as const){
  const proposal=f.event({stage:4,intake_status:'completed',decision_id:randomUUID(),outcome_tag:outcome,outcome_explanation:'  Proposed patient resolution  '});
  assert.equal(nativeEvent.parse(proposal).outcome_explanation,'Proposed patient resolution');
  for(const patch of [{decision_id:null},{outcome_tag:null},{outcome_explanation:null},{outcome_explanation:'    '},{outcome_explanation:'abcd'}])assert.equal(nativeEvent.safeParse({...proposal,...patch}).success,false);
  const applied=disputeFixture();await applied.submit();process.env.VITAL_TRACE_SERVICE_ACTOR_ID=applied.serviceId;
  const decision=randomUUID(),explanation='Proposed patient resolution';await applied.receive(applied.event({stage:4,intake_status:'completed',decision_id:decision,outcome_tag:outcome,outcome_explanation:explanation}));
  await applied.respond('acknowledge');await applied.receive(applied.event({stage:5,intake_status:'resolved',decision_id:decision,outcome_tag:outcome,outcome_explanation:explanation,resolution_method:'patient_acknowledged'}));
  assert.equal(applied.state().row.status,outcome==='complete'?'confirmed':outcome==='invalidate'?'invalid':'in_review');
  if(outcome==='invalidate')assert.ok(applied.effects.includes('cancel'));
  if(outcome==='reschedule')assert.equal(applied.report().rescheduleGranted,true);
 }
 const legacy=disputeFixture();await legacy.submit();process.env.VITAL_TRACE_SERVICE_ACTOR_ID=legacy.serviceId;await legacy.receive(legacy.event({stage:2,intake_status:'approved'}));assert.equal(legacy.report().stage,2);
 const rejected=disputeFixture();await rejected.submit();process.env.VITAL_TRACE_SERVICE_ACTOR_ID=rejected.serviceId;const deadline=rejected.state().row.completionDeadlineAt;await rejected.receive(rejected.event({stage:2,intake_status:'rejected',ticket_id:null,rejection_reason:'Not eligible for investigation'}));assert.equal(rejected.state().row.status,'confirmed');assert.equal((rejected.state().row as any).reviewHold,false);assert.deepEqual(rejected.state().row.completionDeadlineAt,deadline);await assert.rejects(rejected.submit(),statusIs(409));
});

test('native dispute responses preserve deadlines and confirmed outcomes through retries',async t=>{
 const f=disputeFixture();nativeFlags(t,f.serviceId);await f.submit();await f.receive(f.event());
 const decision=randomUUID(),proposal=f.event({stage:4,intake_status:'completed',decision_id:decision,outcome_tag:'complete',outcome_explanation:'Complete after owner checks'});
 const receipt=await f.receive(proposal);const originalDeadline=f.state().row.completionDeadlineAt;f.advance(3600000);
 assert.deepEqual(await f.receive(proposal),receipt);await f.receive(f.event({...proposal,event_id:randomUUID(),state_version:f.report().stateVersion+1}));assert.equal(new Date(f.report().acknowledgmentDeadlineAt).toISOString(),receipt.acknowledgment_deadline_at);
 await f.respond('reject','Still missing documents');assert.equal(f.report().stage,4);assert.equal(f.responses[0].status,'pending');assert.equal((f.state().row as any).reviewHold,true);
 f.advance(73*3600000);assert.deepEqual(await f.timeout(),{confirmed:false});
 await f.receive(f.event({decision_id:decision}));assert.equal(f.report().stage,3);assert.equal(f.report().acknowledgmentDeadlineAt,null);assert.equal(f.responses[0].status,'completed');
 const next=randomUUID();await f.receive(f.event({stage:4,intake_status:'completed',decision_id:next,supersedes_decision_id:decision,outcome_tag:'complete',outcome_explanation:'Updated completion resolution'}));
 assert.equal(new Date(f.report().acknowledgmentDeadlineAt).getTime(),f.clock()+72*3600000);
 await assert.rejects(f.respond('reject','bad'));
 const response=await f.respond('acknowledge');assert.equal(response.operationStatus,'pending');assert.equal(f.state().row.status,'in_review');f.advance(73*3600000);assert.deepEqual(await f.timeout(),{confirmed:false});
 const final=f.event({stage:5,intake_status:'resolved',decision_id:next,outcome_tag:'complete',outcome_explanation:'Updated completion resolution',resolution_method:'patient_acknowledged'});await f.receive(final);await f.receive(final);
 assert.equal(f.state().row.status,'confirmed');assert.deepEqual(f.state().row.completionDeadlineAt,originalDeadline);assert.equal(f.responses[1].status,'completed');
 const auto=disputeFixture();process.env.VITAL_TRACE_SERVICE_ACTOR_ID=auto.serviceId;await auto.submit();const autoDecision=randomUUID();await auto.receive(auto.event({stage:4,intake_status:'completed',decision_id:autoDecision,outcome_tag:'reschedule',outcome_explanation:'Choose a replacement slot'}));assert.deepEqual(await auto.timeout(),{confirmed:false});auto.advance(72*3600000);const timeout=await auto.timeout();assert.equal(timeout.confirmed,true);assert.deepEqual(await auto.timeout(),timeout);await assert.rejects(auto.respond('acknowledge'),statusIs(409));await auto.receive(auto.event({stage:5,intake_status:'auto_resolved',decision_id:autoDecision,outcome_tag:'reschedule',outcome_explanation:'Choose a replacement slot',resolution_method:'auto_resolved_72h'}));assert.equal(auto.report().rescheduleGranted,true);assert.equal((auto.state().row as any).reviewHold,true);assert.equal(auto.reviews.length,1);
});

// SCH-12: expiry is a read/access cutoff, not a prohibition on disposition.
test('overdue pending rejection commits once even after expiry processing',async()=>{
 const f=fixture();Object.assign(f.state().row,{scheduledAt:new Date(f.now-7200000),proposedEndAt:new Date(f.now-3600000),expiryProcessedAt:new Date(f.now-1000)});
 const workflowId=randomUUID();await assert.rejects(f.module(true).prepareWorkflow(f.actor('workflow.prepare'),f.meta(),{workflowId,kind:'approve',appointmentId:f.id,expectedVersion:0,meetingProvider:'gmeet',meetingUrl:'https://meet.google.com/abc-defg-hij'}),{code:'APPOINTMENT_APPROVAL_INVALID'});
 const meta=f.meta(),actor=f.actor('reject');const result=await f.module().reject(actor,f.id,meta,{expectedVersion:0,reason:'Overdue request'});
 assert.equal(result.status,'rejected');assert.equal(f.state().logs.length,1);
 assert.deepEqual(await f.module().reject(actor,f.id,meta,{expectedVersion:0,reason:'Overdue request'}),result);assert.equal(f.state().logs.length,1);
});

test('maintenance leaves unconfirmed doctor visits unresolved while preserving legitimate expiry',async()=>{
 const f=fixture();Object.assign(f.state().row,{status:'confirmed',scheduledAt:new Date(f.now-3*86400000),proposedEndAt:new Date(f.now-2*86400000),completionDeadlineAt:new Date(f.now-1)});
 await createAppointmentMaintenance(f.pool,f.owners,undefined,()=>f.now).lifecycle();
 assert.equal(f.state().row.status,'confirmed');assert.equal(f.state().row.doctorConfirmedAt,null);
 assert.equal(f.effects.includes('complete'),false);assert.equal(f.state().events.some(e=>e.eventType==='vital.appointment.completed'),false);
});

test('completion denies forged acknowledgment fields foreign actors and stale versions without writes',async()=>{
 for(const scenario of ['forged','foreign','stale'] as const){
  const f=fixture();Object.assign(f.state().row,{status:'confirmed',scheduledAt:new Date(f.now-1000)});const before=structuredClone(f.state()),actor=f.actor('complete','patient');
  if(scenario==='foreign')actor.authId=randomUUID();
  await assert.rejects(f.module(true).complete(actor,f.id,f.meta(),scenario==='forged'?{expectedVersion:0,doctorConfirmedAt:new Date(f.now).toISOString()}:{expectedVersion:scenario==='stale'?999:0}));
  assert.deepEqual(f.state(),before);assert.deepEqual(f.effects,[]);
 }
});

test('demo F2F outcome gates remain doctor owned idempotent and booking only',async()=>{
 const saved={...process.env};try{
  process.env.APP_ENV='staging';process.env.VITAL_APPOINTMENT_DEMO_ENABLED='true';process.env.VITAL_DEMO_COMPLETION_START_ENABLED='false';process.env.VITAL_DEMO_NO_SHOW_TIME_ENABLED='false';
  for(const kind of ['complete','no-show'] as const){
   const f=fixture();Object.assign(f.state().row,{status:'confirmed',consultationType:'in_person'});
   const actor=f.actor(kind),meta=f.meta();const invoke=()=>kind==='complete'?f.module().complete(actor,f.id,meta,{expectedVersion:0}):f.module().noShow(actor,f.id,meta,{expectedVersion:0});
   const result=await invoke();assert.equal(result.status,kind==='complete'?'completed':'no_show');assert.deepEqual(await invoke(),result);assert.equal(f.effects.length,0);assert.equal(f.billingInserts.length,0);
  }
  const patient=fixture();Object.assign(patient.state().row,{status:'confirmed',consultationType:'in_person'});await assert.rejects(patient.module().noShow(patient.actor('no-show','patient'),patient.id,patient.meta(),{expectedVersion:0}),statusIs(403));assert.equal(patient.state().row.status,'confirmed');
 }finally{for(const key of Object.keys(process.env))if(!(key in saved))delete process.env[key];Object.assign(process.env,saved);}
});
