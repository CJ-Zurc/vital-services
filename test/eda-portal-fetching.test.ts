import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import type {Pool} from 'pg';
import type {Actor} from '../src/eda/contracts/actor.js';
import {appointmentSummaries} from '../src/eda/modules/appointment/list-summaries.js';
import {doctorCalendar} from '../src/eda/modules/appointment/calendar-reads.js';
import {createAppointmentReads} from '../src/eda/modules/appointment/appointment-reads.js';
import {patientSummaries} from '../src/eda/modules/records/patient-summaries.js';

function fixture(){
 const authId=randomUUID(),doctorId=randomUUID(),patientAuthId=randomUUID(),calls:string[]=[];
 const actor:Actor={authId,resource:authId,role:'doctor',scopes:['appointments.read','appointments.schedule.read'],serviceId:'vital-web',isSuperAdmin:false,correlationId:randomUUID()};
 const rows=Array.from({length:51},(_,i)=>({id:randomUUID(),version:1,patientAuthId,doctorAuthId:authId,specialty:'General Medicine',status:'confirmed',consultationType:'virtual',
  createdAt:new Date(2099,0,i+1),updatedAt:new Date(2099,0,i+1),scheduledAt:new Date(2099,0,i+1),proposedEndAt:null,isPublished:false,slotDate:'2099-01-01',startTime:'23:30:00',endTime:'00:30:00',sourceAppointmentId:null,appointmentKind:'standard',doctorConfirmedAt:null,patientConfirmedAt:null,reviewHold:false,paymentStatus:null}));
 let revoked=false;
 const query=async(sql:string,args:unknown[]=[])=>{calls.push(sql);
  if(/^(BEGIN|COMMIT|ROLLBACK)/.test(sql))return{rows:[]};
  if(sql.includes('SELECT p.* FROM vital_'))return{rows:revoked?[]:[{userId:doctorId,specialty:'General Medicine',availabilityType:'both'}]};
  if(sql.includes(' AS revision')&&sql.includes('COUNT(*)'))return{rows:[{revision:'a'.repeat(32),total:'51'}]};
  if(sql.startsWith('SELECT r.*'))return{rows:rows.slice(0,Number(args.at(-1)))};
  if(sql.startsWith('SELECT GREATEST'))return{rows:[{date:'2099-01-01',status:'available',count:51}]};
  if(sql.startsWith('SELECT md5(COALESCE(string_agg(id'))return{rows:[{revision:'b'.repeat(32)}]};
  if(sql.includes('SELECT a.id,a.status'))return{rows:[]};
  throw Error('UNEXPECTED_QUERY:'+sql);
 };
 return{actor,rows,calls,pool:{query,connect:async()=>({query,release(){}})} as unknown as Pool,revoke:()=>{revoked=true;}};
}
test('portal summaries bound results without clinical or provider reads',async()=>{
 const f=fixture(),result=await appointmentSummaries(f.pool,f.actor,{summary:'true'});
 assert.ok('items' in result);if(!('items'in result))return;
 assert.equal(result.items.length,20);assert.equal(result.meta.total,51);assert.ok(result.meta.nextCursor);
 assert.equal(result.items[0].paymentStatus,null);
 assert.ok(!f.calls.some(sql=>/appointment_access|intake_briefs|appointment_logs|records_snapshot|video_/i.test(sql)));
 assert.ok(f.calls.some(sql=>sql.includes('pp."billingLineageId"=a."billingLineageId"')&&sql.includes('pp."associationVersion"=a."associationVersion"')));
});
test('pending request change streams contain only owned revisions',async()=>{
 const f=fixture(),result=await createAppointmentReads(f.pool).streamRequests({...f.actor,scopes:['appointments.requests.read']});
 assert.deepEqual(result,{contractVersion:2,doctorAuthId:f.actor.authId,revision:'b'.repeat(32)});
 assert.equal(f.calls.length,3);assert.ok(!f.calls.some(sql=>/appointment_access|intake_briefs|pre_consultations|appointment_logs|records_snapshot|video_/i.test(sql)));
 f.revoke();await assert.rejects(()=>createAppointmentReads(f.pool).streamRequests({...f.actor,scopes:['appointments.requests.read']}));
});
test('portal cursors reject changed filters and foreign membership',async()=>{
 const f=fixture(),page=await appointmentSummaries(f.pool,f.actor,{summary:'true'});assert.ok('meta'in page);if(!('meta'in page))return;
 await assert.rejects(()=>appointmentSummaries(f.pool,f.actor,{summary:'true',cursor:page.meta.nextCursor,status:'completed'}),{code:'APPOINTMENT_READ_CURSOR_INVALID'});
 await assert.rejects(()=>appointmentSummaries(f.pool,f.actor,{summary:'true',limit:51}));
 await assert.rejects(()=>appointmentSummaries(f.pool,{...f.actor,scopes:[]},{summary:'true'}));
 f.revoke();await assert.rejects(()=>appointmentSummaries(f.pool,f.actor,{summary:'true'}));
});
test('calendar summaries are complete independently of row pages',async()=>{
 const f=fixture(),result=await doctorCalendar(f.pool,f.actor,{view:'calendar',dateFrom:'2099-01-01',dateTo:'2099-01-31'});
 assert.equal(result.days?.[0].count,51);
 const page=await doctorCalendar(f.pool,f.actor,{view:'page',dateFrom:'2099-01-01',dateTo:'2099-01-01'});assert.equal(page.slots?.length,20);assert.equal(page.meta?.total,51);assert.equal(page.slots?.[0].isPublished,false);
 assert.ok(f.calls.some(sql=>sql.includes('GROUP BY 1,2')&&sql.includes("INTERVAL '1 day'")&&sql.includes('NOT s."isPublished"')));
 assert.ok(!f.calls.some(sql=>/appointment_logs|records_snapshot|appointment_access/.test(sql)));
 await assert.rejects(()=>doctorCalendar(f.pool,f.actor,{view:'calendar',dateFrom:'2099-01-01',dateTo:'2099-03-01'}));
});
test('patient summaries remain bounded metadata with fail-closed directory search',async()=>{
 const f=fixture(),result=await patientSummaries(f.pool,f.actor,randomUUID(),{summary:'true'});
 assert.equal(result.items.length,20);assert.equal(result.meta.total,51);
 assert.ok(f.calls.some(sql=>sql.includes('ROW_NUMBER() OVER(PARTITION BY')&&sql.includes('pp."associationVersion"=a."associationVersion"')&&sql.includes('consent_records')));
 assert.ok(!f.calls.some(sql=>/records_snapshots|access-plans|protectedPayload|pre_consultations|appointment_logs/.test(sql)));
 await assert.rejects(()=>patientSummaries({...f.pool,query:async()=>({rows:[]})} as unknown as Pool,f.actor,randomUUID(),{summary:'true',q:'Synthetic'}),{code:'PATIENT_DIRECTORY_INITIALIZING'});
 await assert.rejects(()=>patientSummaries(f.pool,{...f.actor,role:'patient'},randomUUID(),{summary:'true'}));
});
