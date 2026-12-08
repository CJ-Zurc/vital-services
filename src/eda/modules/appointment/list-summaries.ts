import {z} from 'zod';
import type {Pool} from 'pg';
import {DomainError,requireScope,type Actor} from '../../contracts/actor.js';
import {membership} from './appointment.js';
import {dateOnly} from './appointment-contracts.js';
import {directoryGeneration} from '../profile/patient-directory.js';
import {prepareReadPage,readCollectionPage,readPageInput} from '../../infrastructure/read-pages.js';
import {directoryGeneration as doctorDirectoryGeneration} from '../profile/doctor-directory.js';
import {appointmentTiming} from './timing-policy.js';

const input=z.object({summary:z.enum(['true','calendar']),doctorId:z.uuid().optional(),eligibleOnly:z.literal('true').optional(),q:z.string().trim().max(160).optional(),status:z.enum(['all','expired','pending','approved','confirmed','pending_patient_confirmation','pending_payment_verification','rejected','rescheduled','cancelled','completed','no_show','in_review','invalid']).optional(),
 view:z.enum(['all','active','logs','history','schedule']).optional(),dateFrom:dateOnly.optional(),dateTo:dateOnly.optional(),overlap:z.enum(['true','false']).optional(),
 ...readPageInput,limit:z.coerce.number().int().min(1).max(50).default(20)}).strict().refine(v=>!v.dateFrom||!v.dateTo||v.dateFrom<=v.dateTo);
type Row={id:string;version:number;doctorId:string;canRate:boolean;reviewHold:boolean;patientAuthId:string;doctorAuthId:string;status:string;consultationType:string;specialty:string|null;
 scheduledAt:Date;proposedEndAt:Date|null;slotDate:string|null;startTime:string|null;endTime:string|null;sourceAppointmentId:string|null;appointmentKind:string;
 doctorConfirmedAt:Date|null;patientConfirmedAt:Date|null;paymentStatus:string|null};

/** Lists are advisory navigation data. Clinical authorization and owner reads happen only on detail/mutation paths. */
export async function appointmentSummaries(pool:Pool,actor:Actor,raw:unknown,requests=false,clock=Date.now){
 requireScope(actor,requests?'appointments.requests.read':'appointments.read',actor.authId);
 const member=await membership(pool,actor,requests?'doctor':actor.role),v=input.parse(raw);
 if(v.eligibleOnly&&actor.role!=='patient')throw new DomainError(403,'APPOINTMENT_ROLE_DENIED','Patient authority required.');
 if(v.q)await (actor.role==='patient'?doctorDirectoryGeneration(pool):directoryGeneration(pool));
 const page=prepareReadPage(actor,'portal-appointment-summaries',{...v,cursor:undefined,limit:undefined,requests},v,clock);
 const eligible=`a.status='completed' AND f.id IS NULL AND (a."consultationType"='in_person' OR pp.status='paid' AND NOT pp."reviewRequired" AND NOT EXISTS(SELECT 1 FROM saga_operations sg WHERE sg."billingLineageId"=a."billingLineageId" AND sg.status NOT IN ('completed','compensated','cancelled','failed')))`;
 const sql=`SELECT a.id,a.version,a."createdAt",a."updatedAt",a."doctorId",p."authId" AS "patientAuthId",d."authId" AS "doctorAuthId",d.specialty,
 a.status,a."consultationType",a."scheduledAt",a."proposedEndAt",a."sourceAppointmentId",a."appointmentKind",a."doctorConfirmedAt",a."patientConfirmedAt",a."reviewHold",
 s."slotDate"::text AS "slotDate",s."startTime"::text AS "startTime",s."endTime"::text AS "endTime",
 CASE WHEN a."consultationType"='virtual' AND NOT pp."reviewRequired" THEN pp.status ELSE NULL END AS "paymentStatus",COALESCE((${eligible}),false) AS "canRate"
 FROM appointments a JOIN vital_patients p ON p."userId"=a."patientId" JOIN vital_doctors d ON d."userId"=a."doctorId"
 LEFT JOIN feedback f ON f."appointmentId"=a.id AND f."patientId"=a."patientId"
 LEFT JOIN schedules s ON s.id=a."scheduleSlotId"
 LEFT JOIN appointment_payment_projections pp ON pp."appointmentId"=a.id AND pp."billingLineageId"=a."billingLineageId" AND pp."associationVersion"=a."associationVersion"
 WHERE a."${actor.role==='doctor'?'doctorId':'patientId'}"=$1
 AND ($2::text IS NULL OR a.status::text=$2)
 AND ($3::timestamp IS NULL OR a."scheduledAt">=$3 OR $8::boolean AND COALESCE(((s."slotDate"+s."endTime"+CASE WHEN s."endTime"<=s."startTime" THEN INTERVAL '1 day' ELSE INTERVAL '0 day' END) AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'UTC',a."proposedEndAt",a."scheduledAt")>$3)
 AND ($4::timestamp IS NULL OR a."scheduledAt"<$4)
 AND ($5::text IS NULL OR ${actor.role==='patient'?`EXISTS(SELECT 1 FROM doctor_directory_entries de WHERE de.generation=(SELECT generation FROM doctor_directory_state WHERE id=1) AND de."doctorId"=a."doctorId" AND POSITION(lower($5) IN lower(de.name))>0)`:`POSITION(lower($5) IN lower(a.id))>0 OR POSITION(lower($5) IN lower(a.status::text))>0 OR EXISTS(SELECT 1 FROM pre_consultations pc WHERE pc."appointmentId"=a.id AND POSITION(lower($5) IN lower(pc."chiefComplaint"))>0) OR EXISTS(SELECT 1 FROM patient_directory_entries de WHERE de.generation=(SELECT generation FROM patient_directory_state WHERE id=1) AND de."patientId"=a."patientId" AND POSITION(lower($5) IN lower(de.name))>0)`})
 AND ($6::text IS NULL OR $6='all' OR $6='schedule' AND a.status NOT IN ('cancelled','rejected','completed') OR $6='history' AND (a.status='completed' OR a."scheduledAt"<(date_trunc('day',$10::timestamptz AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'UTC') OR $6='active' AND a.status IN ('approved','confirmed') OR $6='logs' AND a.status IN ('completed','no_show','cancelled','rejected','rescheduled'))
 AND ($7::boolean=false OR a.status='pending')
 AND ($11::text IS NULL OR a."doctorId"=$11) AND (NOT $12::boolean OR ${eligible})
 AND ($9::boolean=false OR a.status IN ('pending','approved','confirmed','pending_patient_confirmation') AND CASE WHEN a.status IN ('pending','pending_patient_confirmation') THEN CASE WHEN ${appointmentTiming().enabled.REQUEST_CUTOFF} THEN (a."scheduledAt" AT TIME ZONE 'UTC')+INTERVAL '${appointmentTiming().minutes.REQUEST_GRACE} minutes' ELSE 'infinity'::timestamptz END ELSE CASE WHEN ${appointmentTiming().enabled.AUTO_EXPIRY} THEN COALESCE((s."slotDate"+s."endTime"+CASE WHEN s."endTime"<=s."startTime" THEN INTERVAL '1 day' ELSE INTERVAL '0 day' END) AT TIME ZONE 'Asia/Manila',a."proposedEndAt" AT TIME ZONE 'UTC',a."scheduledAt" AT TIME ZONE 'UTC') ELSE 'infinity'::timestamptz END END <=$10::timestamptz)`,
 values=[member.userId,v.status&&!['all','expired'].includes(v.status)?v.status:null,v.dateFrom?new Date(v.dateFrom+'T00:00:00+08:00'):null,
 v.dateTo?new Date(Date.parse(v.dateTo+'T00:00:00+08:00')+86400000):null,v.q||null,v.view||null,requests,v.overlap==='true',v.status==='expired',new Date(clock()),v.doctorId??null,v.eligibleOnly==='true'];
 if(v.summary==='calendar'){
  if(!v.dateFrom||!v.dateTo||Date.parse(v.dateTo)-Date.parse(v.dateFrom)>=31*86400000)throw new DomainError(400,'APPOINTMENT_CALENDAR_RANGE_INVALID','Choose one calendar month.');
  const days=(await pool.query(`SELECT GREATEST(COALESCE(r."slotDate"::date,(r."scheduledAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Manila')::date),$13::date)::text AS date,r.status,r."consultationType",CASE WHEN r.status IN ('pending','pending_patient_confirmation') THEN ${appointmentTiming().enabled.REQUEST_CUTOFF} AND (r."scheduledAt" AT TIME ZONE 'UTC')+INTERVAL '${appointmentTiming().minutes.REQUEST_GRACE} minutes'<=$10::timestamptz ELSE ${appointmentTiming().enabled.AUTO_EXPIRY} AND COALESCE((r."slotDate"::date+r."endTime"::time+CASE WHEN r."endTime"::time<=r."startTime"::time THEN INTERVAL '1 day' ELSE INTERVAL '0 day' END) AT TIME ZONE 'Asia/Manila',r."proposedEndAt" AT TIME ZONE 'UTC',r."scheduledAt" AT TIME ZONE 'UTC')<=$10::timestamptz END AS expired,COUNT(*)::int AS count FROM (${sql}) r WHERE r.status NOT IN ('cancelled','rejected','completed') GROUP BY 1,2,3,4 ORDER BY 1,2,3,4`,[...values,v.dateFrom])).rows;
  await membership(pool,actor,requests?'doctor':actor.role);return{summary:'calendar' as const,ownerAuthId:actor.authId,days,timing:appointmentTiming()};
 }
 const result=await readCollectionPage<Row&{createdAt:Date;updatedAt:Date}>(pool,page,{sql,values,order:v.view==='schedule'?[{key:'scheduledAt',direction:'ASC',cast:'timestamp'},{key:'id',direction:'ASC',cast:'text'}]:requests?[{key:'createdAt',direction:'DESC',cast:'timestamp'},{key:'id',direction:'ASC',cast:'text'}]:[{key:'updatedAt',direction:'DESC',cast:'timestamp'},{key:'createdAt',direction:'DESC',cast:'timestamp'},{key:'id',direction:'ASC',cast:'text'}]});
 if((await membership(pool,actor,requests?'doctor':actor.role)).userId!==member.userId)throw new DomainError(409,'APPOINTMENT_READ_CHANGED','Membership changed.');
 return{summary:true as const,items:result.items.map(({createdAt:_created,updatedAt:_updated,...row})=>row),meta:result.meta,timing:appointmentTiming()};
}
