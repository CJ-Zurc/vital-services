import {z} from 'zod';
import type {Pool} from 'pg';
import type {Actor} from '../../contracts/actor.js';
import {DomainError} from '../../contracts/actor.js';
import {prepareReadPage,readCollectionPage,readPageInput} from '../../infrastructure/read-pages.js';
import {appointmentTiming} from '../appointment/timing-policy.js';
import {directoryGeneration} from '../profile/patient-directory.js';

const input=z.object({summary:z.literal('true'),q:z.string().trim().max(160).optional(),...readPageInput,limit:z.coerce.number().int().min(1).max(50).default(20)}).strict();
type Row={id:string;authId:string;lastAppointmentId:string;lastVisit:Date;lastAppointmentStatus:string;consultationType:string;paymentStatus:string|null;paperworkClosed:boolean;recordSource:'live'|'snapshot';};
/** Metadata only. Opening an episode remains the authority for records and issuance. */
export async function patientSummaries(pool:Pool,actor:Actor,doctorId:string,raw:unknown,clock=Date.now){
 const v=input.parse(raw);if(v.q)await directoryGeneration(pool);
 if(actor.role!=='doctor')throw new DomainError(403,'RECORDS_DOCTOR_DENIED','Doctor authority required.');
 const live=`g.status='live' AND g."frozenSnapshotId" IS NULL AND a.status='confirmed' AND a."paperworkLockedAt" IS NULL AND a."doctorConfirmedAt" IS NULL AND EXISTS(SELECT 1 FROM appointment_access ax WHERE ax."appointmentId"=a.id AND ax."grantedAt" IS NOT NULL AND ax."revokedAt" IS NULL AND (ax."grantUntil">$3 OR ${!appointmentTiming().enabled.PAPERWORK_DEADLINE}))`;
 const page=prepareReadPage(actor,'records-patient-summaries',{q:v.q??null},v,clock);
 const result=await readCollectionPage<Row>(pool,page,{sql:`SELECT r.id,r."authId",r."lastAppointmentId",r."lastVisit",r."lastAppointmentStatus",r."consultationType",r."paymentStatus",r."paperworkClosed",r."recordSource" FROM (
 SELECT p."userId" AS id,p."authId",a.id AS "lastAppointmentId",a."scheduledAt" AS "lastVisit",a.status AS "lastAppointmentStatus",a."consultationType",
 CASE WHEN a."consultationType"='virtual' AND NOT pp."reviewRequired" THEN pp.status ELSE NULL END AS "paymentStatus",
 (a."doctorConfirmedAt" IS NOT NULL OR a."paperworkLockedAt" IS NOT NULL OR a.status='completed') AS "paperworkClosed",
 CASE WHEN ${live} THEN 'live' ELSE 'snapshot' END AS "recordSource",
 ROW_NUMBER() OVER(PARTITION BY p."userId" ORDER BY CASE WHEN ${live} THEN 0 ELSE 1 END,a."scheduledAt" DESC,a.id) AS n
 FROM records_episode_grants g JOIN appointments a ON a.id=g."appointmentId" AND a."doctorId"=g."doctorId" AND a."patientId"=g."patientId"
 JOIN vital_patients p ON p."userId"=a."patientId"
 LEFT JOIN appointment_payment_projections pp ON pp."appointmentId"=a.id AND pp."billingLineageId"=a."billingLineageId" AND pp."associationVersion"=a."associationVersion"
 WHERE g."doctorId"=$1 AND (g."snapshotId" IS NOT NULL OR ${live})
 AND COALESCE((SELECT c.accepted FROM consent_records c WHERE c."patientId"=a."patientId" AND c."consentType"='medical_record' AND (c."appointmentId" IS NULL OR c."appointmentId"=a.id) ORDER BY c."consentedAt" DESC,c.id DESC LIMIT 1),false)
 AND ($2::text IS NULL OR POSITION(lower($2) IN lower(p."userId"))>0 OR EXISTS(SELECT 1 FROM patient_directory_entries de WHERE de.generation=(SELECT generation FROM patient_directory_state WHERE id=1) AND de."patientId"=p."userId" AND POSITION(lower($2) IN lower(de.name))>0))
 ) r WHERE r.n=1`,values:[doctorId,v.q||null,new Date(page.at)],order:[{key:'lastVisit',direction:'DESC',cast:'timestamp'},{key:'id',direction:'ASC',cast:'text'}]});
 return{summary:true,ownerAuthId:actor.authId,items:result.items,meta:result.meta};
}
