import {z} from 'zod';
import type {Pool} from 'pg';
import {requireScope,type Actor} from '../../contracts/actor.js';
import {membership} from './appointment.js';
import {dateOnly} from './appointment-contracts.js';
import {prepareReadPage,readCollectionPage,readPageInput} from '../../infrastructure/read-pages.js';
import {serializeReadSlot,type SlotRow} from './appointment-reads.js';
const inputSchema=z.object({view:z.enum(['calendar','page']),dateFrom:dateOnly,dateTo:dateOnly,...readPageInput,limit:z.coerce.number().int().min(1).max(50).default(20)}).strict().refine(v=>v.dateFrom<=v.dateTo&&Date.parse(v.dateTo)-Date.parse(v.dateFrom)<31*86400000,'Choose at most one calendar month');
// No clinical data, access-plan preparation or external owner calls in calendar reads.
export async function doctorCalendar(pool:Pool,actor:Actor,raw:unknown,clock=Date.now){
 requireScope(actor,'appointments.schedule.read',actor.authId);const member=await membership(pool,actor,'doctor'),v=inputSchema.parse(raw);
 const end=`s."slotDate"+s."endTime"+CASE WHEN s."endTime"<=s."startTime" THEN INTERVAL '1 day' ELSE INTERVAL '0 day' END`;
 const base=`FROM schedules s LEFT JOIN (SELECT "scheduleSlotId",COUNT(*) FILTER(WHERE status IN ('approved','confirmed'))::int AS booked,COUNT(*) FILTER(WHERE status='pending')::int AS pending,COUNT(*) FILTER(WHERE status='confirmed' AND "consultationType"='in_person')::int AS in_person FROM appointments WHERE "doctorId"=$1 AND status IN ('pending','approved','confirmed') AND "scheduleSlotId" IN (SELECT sx.id FROM schedules sx WHERE sx."doctorId"=$1 AND sx."slotDate">=$2::date-1 AND sx."slotDate"<$3::date+1) GROUP BY "scheduleSlotId") b ON b."scheduleSlotId"=s.id WHERE s."doctorId"=$1 AND ${end}>$2::date AND s."slotDate"<$3::date+1`;
 const args=[member.userId,v.dateFrom,v.dateTo];
 const doctor={specialty:member.specialty??null,availabilityType:member.availabilityType??null};
 if(v.view==='calendar'){
  const rows=(await pool.query(`SELECT GREATEST(s."slotDate",$2::date)::text AS date,CASE WHEN COALESCE(b.in_person,0)>0 THEN 'booked' WHEN ((s."slotDate"+s."startTime") AT TIME ZONE 'Asia/Manila')<=$4 THEN 'expired' WHEN COALESCE(b.booked,0)>0 THEN 'booked' WHEN COALESCE(b.pending,0)>0 THEN 'pending' WHEN NOT s."isPublished" THEN 'draft' ELSE 'available' END AS status,COUNT(*)::int AS count ${base} GROUP BY 1,2 ORDER BY 1,2`,[...args,new Date(clock())])).rows;
  await membership(pool,actor,'doctor');return{view:'calendar',ownerAuthId:actor.authId,doctor,days:rows,range:{from:v.dateFrom,to:v.dateTo}};
 }
 const page=prepareReadPage(actor,'doctor-calendar-slots',{from:v.dateFrom,to:v.dateTo},v,clock);
 const result=await readCollectionPage<SlotRow>(pool,page,{sql:`SELECT s.id,s.version,s."slotDate"::text AS "slotDate",s."startTime"::text AS "startTime",s."endTime"::text AS "endTime",s."consultationType",s."isPublished",COALESCE(b.booked,0) AS "bookedCount",COALESCE(b.pending,0) AS "pendingCount" ${base}`,values:args,order:[{key:'slotDate',direction:'ASC',cast:'date'},{key:'startTime',direction:'ASC',cast:'time'},{key:'id',direction:'ASC',cast:'text'}]});
 const bookings=result.items.length?(await pool.query(`SELECT a.id,a.status,a."consultationType",a."scheduleSlotId",p."authId" AS "patientAuthId" FROM appointments a JOIN vital_patients p ON p."userId"=a."patientId" WHERE a.id IN (SELECT id FROM (SELECT id,ROW_NUMBER() OVER(PARTITION BY "scheduleSlotId" ORDER BY CASE WHEN status IN ('approved','confirmed') THEN 0 ELSE 1 END,id) AS n FROM appointments WHERE "doctorId"=$1 AND "scheduleSlotId"=ANY($2::text[]) AND status IN ('pending','approved','confirmed')) ranked WHERE n=1) ORDER BY a.id`,[member.userId,result.items.map(r=>r.id)])).rows:[];
 // One booking can occupy a slot; pending requests are references only, never full records.
 const slots=result.items.map(r=>serializeReadSlot({...r,appointments:bookings.filter(b=>b.scheduleSlotId===r.id).map(b=>({...b,patientId:null}))},clock()));
 const appointments=bookings.map(b=>{const s=result.items.find(s=>s.id===b.scheduleSlotId)!;return{id:b.id,patientAuthId:b.patientAuthId,status:b.status,consultationType:b.consultationType,date:s.slotDate,startTime:s.startTime.slice(0,5),endTime:s.endTime.slice(0,5),endsNextDay:s.endTime<=s.startTime};});
 await membership(pool,actor,'doctor');return{view:'page',ownerAuthId:actor.authId,doctor,slots,appointments,meta:result.meta};
}
