import {appointmentSummaries} from './list-summaries.js';
import {doctorCalendar} from './calendar-reads.js';
import {appointmentTiming} from './timing-policy.js';
import {completionPermissions} from './completion-permissions.js';
import {directoryGeneration as patientDirectoryGeneration} from '../profile/patient-directory.js';
import {directoryGeneration} from '../profile/doctor-directory.js';
import { patientDoctorRatings } from './patient-ratings.js';
import { isDeepStrictEqual } from 'node:util';
import { appointmentPayloadCrypto } from './access-crypto.js';
import { restrictedBrief } from './appointment-summary.js';
import type { IntakePayload,Concept } from '../intelligence/contracts.js';
import { appointmentAccessState } from './appointment-access.js';
import { reviewIntake,reviewText } from './review-sanitizer.js';
import type { Pool } from 'pg';
import { readDoctorDashboard } from './doctor-dashboard.js';
import { z } from 'zod';
import { DomainError, requireScope, type Actor } from '../../contracts/actor.js';
import { membership,readAppointment } from './appointment.js';
import { dateOnly, slotInterval, type AppointmentRow } from './appointment-contracts.js';
import type { PaymentStore } from '../payment/payment-store.js';
import type { VideoRuntime } from '../video/runtime.js';
import { prepareReadPage, readCollectionPage, readPageInput, collectReadPages } from '../../infrastructure/read-pages.js';

const states = ['pending','approved','confirmed','pending_patient_confirmation','pending_payment_verification','rejected','rescheduled','cancelled','completed','no_show','in_review','invalid'] as const;
const filters = z.object({status:z.enum([...states,'all','expired']).optional(),dateFrom:dateOnly.optional(),dateTo:dateOnly.optional(),q:z.string().trim().max(160).optional(),view:z.enum(['all','logs','active']).optional(),appointmentId:z.uuid().optional(),overlap:z.enum(['true','false']).optional(),...readPageInput,limit:z.coerce.number().int().min(1).max(50).default(20)}).strict()
  .refine(x=>!x.dateFrom||!x.dateTo||x.dateFrom<=x.dateTo);
const active = ['pending','approved','confirmed','pending_patient_confirmation'];
const label = (type:string) => type==='both'?'Virtual or In-Person':type==='in_person'?'In-Person':'Virtual';
interface SlotBooking {id:string;status:string;consultationType:string;patientId:string}
export interface SlotRow {id:string;version:number;slotDate:string;startTime:string;endTime:string;consultationType:string;isPublished:boolean;appointments:SlotBooking[];pendingCount?:number;bookedCount?:number}
interface CalendarFields {slotDate:string|null;startTime:string|null;endTime:string|null}
interface RelatedRow extends CalendarFields {id:string;status:string;sourceAppointmentId:string|null;followUpOfAppointmentId:string|null;scheduledAt:Date;proposedEndAt:Date|null;updatedAt:Date;cancellationReason:string|null;statusLogs:{note:string|null;changedAt:string}[]}
interface ReadRow extends AppointmentRow,CalendarFields {hasPendingCompletionProposal?:boolean;specialty:string|null;followUpOfAppointmentId:string|null;cancellationReason:string|null;rejectionReason:string|null;createdAt:Date;updatedAt:Date;autoCompletedAt:Date|null;chiefComplaint:string|null;opqrst:unknown;sessionStartedAt:Date|null;sessionEndedAt:Date|null;ownRating:number|null;ratingVersion?:number;ratingSubmittedAt:Date|null;ratingPaymentEligible:boolean}
interface DoctorRow {id:string;authId:string;specialty:string|null;bio:string|null;education:string|null;availabilityType:string|null;virtualFee:string|null;inPersonFee:string|null;starRating:number;hospitals:string[]}
interface DateBlockRow {id:string;version:number;startDate:string;endDate:string;weekday:number|null}
interface LogRow {id:string;fromStatus:string|null;toStatus:string;changedByRole:string|null;note:string|null;changedAt:Date}
const paging = z.object(readPageInput).strict();
export interface AppointmentReadOwners { payment?:Pick<PaymentStore,'byAppointment'>; video?:Pick<VideoRuntime,'resource'> }
export function serializeReadSlot(row:SlotRow, now=Date.now(), publicView=false) {
  const slotDate=String(row.slotDate).slice(0,10),startTime=String(row.startTime).slice(0,5),endTime=String(row.endTime).slice(0,5);
  const appointments=row.appointments??[];
  const bookings=appointments.filter(a=>['approved','confirmed'].includes(a.status));
  const pending=appointments.filter(a=>a.status==='pending');
  const isExpired=slotInterval(slotDate,startTime,endTime).startsAt.getTime()<=now;
  const item=(a:SlotBooking)=>({id:a.id,status:a.status,consultationType:a.consultationType,patientId:null});
  const booked=(row.bookedCount??bookings.length)>0,hasPending=(row.pendingCount??pending.length)>0;
  return {id:row.id,version:row.version,slotDate,startTime,endTime,endsNextDay:endTime<=startTime,consultationType:row.consultationType,
    consultationTypeLabel:label(row.consultationType),isPublished:row.isPublished,isExpired,hasPendingRequest:hasPending,
    hasActiveBooking:booked,isBooked:booked,isSelectable:row.isPublished&&!isExpired&&!booked,
    appointments:publicView?[]:bookings.map(item),pendingAppointments:publicView?[]:pending.map(item)};
}
function unavailable(owner:string):never {throw new DomainError(503,'APPOINTMENT_'+owner+'_READ_UNAVAILABLE','Required read owner is unavailable.');}

export function createAppointmentReads(pool:Pool, owners:AppointmentReadOwners={}, clock=Date.now) {
  async function authorizeItem(actor:Actor,id:string,scope='appointments.read') {
    requireScope(actor,scope,id);const member=await membership(pool,actor);
    const row=(await pool.query<{id:string;patientId:string;doctorId:string}>(
      'SELECT id,"patientId","doctorId" FROM appointments WHERE id=$1',[z.uuid().parse(id)])).rows[0];
    if(!row||(actor.role==='patient'?row.patientId:row.doctorId)!==member.userId)throw new DomainError(403,'APPOINTMENT_OWNER_DENIED','Appointment access denied.');
    return row;
  }
  async function historyPage(actor:Actor,id:string,input:unknown={},check=true) {
    if(check)await authorizeItem(actor,id);
    const query=paging.parse(input),page=prepareReadPage(actor,'appointments:'+id+':history',{},query,clock);
    const result=await readCollectionPage<LogRow>(pool,page,{sql:'SELECT id,"fromStatus","toStatus","changedByRole",note,"changedAt" FROM appointment_logs WHERE "appointmentId"=$1',
      values:[id],order:[{key:'changedAt',direction:'ASC',cast:'timestamp'},{key:'id',direction:'ASC',cast:'text'}]});
    if(check)await authorizeItem(actor,id);if(actor.role==='doctor'&&!(await appointmentAccessState(pool,await readAppointment(pool,id))).identityUnlocked)return{...result,items:result.items.map(l=>({...l,note:null}))};return result;
  }
  async function relatedPage(actor:Actor,row:{id:string;sourceAppointmentId:string|null;patientId:string;doctorId:string},input:unknown={},visible=true) {
    const query=paging.parse(input),page=prepareReadPage(actor,'appointments:'+row.id+':relationships',{patientId:row.patientId,doctorId:row.doctorId,visible},query,clock);
    return readCollectionPage<RelatedRow>(pool,page,{sql:`SELECT a.id,a.status,a."sourceAppointmentId",a."followUpOfAppointmentId",a."scheduledAt",a."proposedEndAt",a."updatedAt",a."cancellationReason",
      s."slotDate"::text AS "slotDate",s."startTime"::text AS "startTime",s."endTime"::text AS "endTime",'[]'::jsonb AS "statusLogs"
      FROM appointments a LEFT JOIN schedules s ON s.id=a."scheduleSlotId" WHERE (a.id=$2 OR a."sourceAppointmentId"=$1 OR a."followUpOfAppointmentId"=$1)
      AND a."patientId"=$3 AND a."doctorId"=$4 AND $5::boolean`,values:[row.id,row.sourceAppointmentId,row.patientId,row.doctorId,visible],
      order:[{key:'updatedAt',direction:'DESC',cast:'timestamp'},{key:'id',direction:'ASC',cast:'text'}]});
  }
  async function calendarRevision(doctorId:string,range:{dateFrom?:string;dateTo?:string}={}) {
    const row=(await pool.query<{revision:string}>(`SELECT md5(jsonb_build_array(
      (SELECT row_to_json(d) FROM vital_doctors d WHERE d."userId"=$1),
      (SELECT COALESCE(string_agg(s.id||':'||s.version::text,',' ORDER BY s.id),'') FROM schedules s WHERE s."doctorId"=$1
        AND ($2::date IS NULL OR s."slotDate"+s."endTime"+CASE WHEN s."endTime"<=s."startTime" THEN INTERVAL '1 day' ELSE INTERVAL '0 day' END>$2::date) AND ($3::date IS NULL OR s."slotDate"<$3::date+1)),
      (SELECT COALESCE(string_agg(row_to_json(b)::text,',' ORDER BY b.id),'') FROM doctor_date_blocks b WHERE b.doctor_id=$1
        AND ($2::date IS NULL OR b.end_date>=$2::date) AND ($3::date IS NULL OR b.start_date<=$3::date)),
      (SELECT COALESCE(string_agg(a.id||':'||a.version::text,',' ORDER BY a.id),'') FROM appointments a LEFT JOIN schedules s ON s.id=a."scheduleSlotId" WHERE a."doctorId"=$1
        AND ($2::date IS NULL OR COALESCE((s."slotDate"+s."endTime"+CASE WHEN s."endTime"<=s."startTime" THEN INTERVAL '1 day' ELSE INTERVAL '0 day' END) AT TIME ZONE 'Asia/Manila',a."proposedEndAt" AT TIME ZONE 'UTC',a."scheduledAt" AT TIME ZONE 'UTC')>($2::date::timestamp AT TIME ZONE 'Asia/Manila'))
        AND ($3::date IS NULL OR (a."scheduledAt" AT TIME ZONE 'UTC')<(($3::date+1)::timestamp AT TIME ZONE 'Asia/Manila')))
      )::text) AS revision`,[doctorId,range.dateFrom??null,range.dateTo??null])).rows[0];
    return row!.revision;
  }
  async function slots(actor:Actor,doctorId:string,input:unknown={},publicView=false) {
    const query=z.object({...readPageInput,dateFrom:dateOnly.optional(),dateTo:dateOnly.optional(),availableOnly:z.literal('true').optional(),consultationType:z.enum(['virtual','in_person']).optional()}).strict().refine(v=>!v.dateFrom||!v.dateTo||v.dateFrom<=v.dateTo).parse(input),page=prepareReadPage(actor,'schedules:'+doctorId,{publicView,dateFrom:query.dateFrom??null,dateTo:query.dateTo??null,availableOnly:query.availableOnly??null,consultationType:query.consultationType??null},query,clock),revision=await calendarRevision(doctorId,query);
    const result=await readCollectionPage<SlotRow>(pool,page,{sql:`SELECT s.id,s.version,s."slotDate"::text,s."startTime"::text,s."endTime"::text,s."consultationType",s."isPublished",
      '[]'::jsonb AS appointments,
      (SELECT COUNT(*)::int FROM appointments a WHERE a."scheduleSlotId"=s.id AND a.status IN ('approved','confirmed')) AS "bookedCount",
      (SELECT COUNT(*)::int FROM appointments a WHERE a."scheduleSlotId"=s.id AND a.status='pending') AS "pendingCount",
      $3::text AS "calendarRevision"
      FROM schedules s WHERE s."doctorId"=$1 AND (NOT $4::boolean OR s."isPublished" OR EXISTS(SELECT 1 FROM appointments a WHERE a."scheduleSlotId"=s.id AND a.status::text=ANY($2::text[]))) AND ($5::date IS NULL OR s."slotDate"+s."endTime"+CASE WHEN s."endTime"<=s."startTime" THEN INTERVAL '1 day' ELSE INTERVAL '0 day' END > $5::date) AND ($6::date IS NULL OR s."slotDate"<$6::date+1)
      AND ($8::text IS NULL OR s."consultationType"::text IN ($8,'both'))
      AND (NOT $7::boolean OR s."isPublished" AND ((s."slotDate"+s."startTime") AT TIME ZONE 'Asia/Manila')>$10::timestamptz
        AND NOT EXISTS(SELECT 1 FROM appointments a WHERE a."scheduleSlotId"=s.id AND (a.status IN ('approved','confirmed') OR a.status='pending' AND a."patientId"=(SELECT "userId" FROM vital_patients WHERE "authId"=$9))))`,
      values:[doctorId,publicView?['approved','confirmed']:active,revision,publicView,query.dateFrom??null,query.dateTo??null,query.availableOnly==='true',query.consultationType??null,actor.authId,new Date(page.at)],
      order:[{key:'slotDate',direction:'ASC',cast:'date'},{key:'startTime',direction:'ASC',cast:'time'},{key:'id',direction:'ASC',cast:'text'}]});
    if(await calendarRevision(doctorId,query)!==revision)throw new DomainError(409,'APPOINTMENT_READ_SNAPSHOT_CHANGED','Calendar changed during composition.');
    return {items:result.items.map(slot=>serializeReadSlot(slot,page.at,publicView)),meta:{...result.meta,calendarRevision:revision}};
  }
  async function blocksPage(actor:Actor,doctorId:string,input:unknown={},future=false) {
    const query=paging.parse(input),page=prepareReadPage(actor,'date-blocks:'+doctorId,{future},query,clock),revision=await calendarRevision(doctorId);
    const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila'}).format(new Date(page.at));
    const result=await readCollectionPage<DateBlockRow>(pool,page,{sql:`SELECT id,version,start_date::text AS "startDate",end_date::text AS "endDate",weekday,$3::text AS "calendarRevision"
      FROM doctor_date_blocks WHERE FALSE AND doctor_id=$1 AND ($2::date IS NULL OR end_date>=$2::date)`,values:[doctorId,future?day:null,revision],
      order:[{key:'startDate',direction:'ASC',cast:'date'},{key:'id',direction:'ASC',cast:'text'}]});
    if(await calendarRevision(doctorId)!==revision)throw new DomainError(409,'APPOINTMENT_READ_SNAPSHOT_CHANGED','Calendar changed during composition.');
    return {...result,meta:{...result.meta,calendarRevision:revision}};
  }
  async function list(actor:Actor,input:unknown={},requests=false,dashboard=false,ids?:string[],nested=false) {
    requireScope(actor,dashboard?'appointments.dashboard.read':requests?'appointments.requests.read':'appointments.read',actor.authId);
    const member=await membership(pool,actor,requests?'doctor':actor.role);
    const filter=filters.parse(input);
    if(filter.q)await patientDirectoryGeneration(pool);
    const page=prepareReadPage(actor,requests?'appointment-requests':dashboard?'doctor-dashboard-cards':actor.role==='doctor'&&filter.view?'doctor-appointment-pages':'appointments',
      {status:requests?'pending':filter.status??'all',dateFrom:filter.dateFrom??null,dateTo:filter.dateTo??null,ids:ids??null,q:filter.q??null,view:filter.view??null,appointmentId:filter.appointmentId??null,overlap:filter.overlap??null},filter,clock);
    const expiring=filter.status==='expired'?` AND a.status IN ('pending','approved','confirmed','pending_patient_confirmation')
      AND CASE WHEN a.status IN ('pending','pending_patient_confirmation') THEN CASE WHEN ${appointmentTiming().enabled.REQUEST_CUTOFF} THEN (a."scheduledAt" AT TIME ZONE 'UTC')+INTERVAL '${appointmentTiming().minutes.REQUEST_GRACE} minutes' ELSE 'infinity'::timestamptz END ELSE CASE WHEN ${appointmentTiming().enabled.AUTO_EXPIRY} THEN COALESCE((s."slotDate"+s."endTime"+CASE WHEN s."endTime"<=s."startTime" THEN INTERVAL '1 day' ELSE INTERVAL '0 day' END) AT TIME ZONE 'Asia/Manila',
        a."proposedEndAt" AT TIME ZONE 'UTC',a."scheduledAt" AT TIME ZONE 'UTC') ELSE 'infinity'::timestamptz END END<=$6::timestamptz`:'';
    const pageResult=await readCollectionPage<ReadRow>(pool,page,{sql:`SELECT a.*,p."authId" AS "patientAuthId",d."authId" AS "doctorAuthId",d.specialty,EXISTS(SELECT 1 FROM appointments cp WHERE cp."sourceAppointmentId"=a.id AND cp.status IN ('pending','pending_patient_confirmation')) AS "hasPendingCompletionProposal",
      s."slotDate"::text AS "slotDate",s."startTime"::text AS "startTime",s."endTime"::text AS "endTime",s."isPublished",s."consultationType" AS "slotType",
      ad.id AS "disputeId", ad."resolutionMethod", ad."rescheduleGranted" AND ad."rescheduleConsumedAt" IS NULL AS "disputeRescheduleAvailable",
      ad."traceCaseId",
      ad."traceTicketId",
      ad."traceTicketNumber",
      ad."traceDisputeSeq",
      ad.stage AS "disputeStage",
      ad.description AS "disputeReason",
      ad."rejectionReason" AS "disputeRejectionReason",
      ad."proposedOutcomeTag" AS "proposedResolutionTag",
      ad."proposedExplanation",
      ad."acknowledgmentDeadlineAt",
      ad."createdAt" AS "disputedAt",
      (SELECT f."starRating" FROM feedback f WHERE f."appointmentId"=a.id AND f."patientId"=a."patientId") AS "ownRating",
      (SELECT f."ratingVersion" FROM feedback f WHERE f."appointmentId"=a.id AND f."patientId"=a."patientId") AS "ratingVersion",
      (SELECT f."submittedAt" FROM feedback f WHERE f."appointmentId"=a.id AND f."patientId"=a."patientId") AS "ratingSubmittedAt",
      EXISTS(SELECT 1 FROM appointment_payment_projections pp WHERE pp."appointmentId"=a.id AND pp.status='paid' AND NOT pp."reviewRequired"
        AND pp."billingLineageId"=a."billingLineageId" AND pp."associationVersion"=a."associationVersion") AND NOT EXISTS(SELECT 1 FROM saga_operations sg WHERE sg."billingLineageId"=a."billingLineageId"
          AND sg.status NOT IN ('completed','compensated','cancelled','failed')) AS "ratingPaymentEligible",
      pc."chiefComplaint",pc.opqrst,c."sessionStartedAt",c."sessionEndedAt",
      (SELECT md5(COALESCE(string_agg(row_to_json(l)::text,',' ORDER BY l.id),'')) FROM appointment_logs l WHERE l."appointmentId"=a.id) AS "historyRevision",
      (SELECT md5(COALESCE(string_agg(r.id||':'||r.version::text,',' ORDER BY r.id),'')) FROM appointments r WHERE
        (r.id=a."sourceAppointmentId" OR r."sourceAppointmentId"=a.id OR r."followUpOfAppointmentId"=a.id)
        AND r."patientId"=a."patientId" AND r."doctorId"=a."doctorId") AS "relationshipsRevision"
      FROM appointments a JOIN vital_patients p ON p."userId"=a."patientId" JOIN vital_doctors d ON d."userId"=a."doctorId"
      LEFT JOIN schedules s ON s.id=a."scheduleSlotId" LEFT JOIN pre_consultations pc ON pc."appointmentId"=a.id
      LEFT JOIN consultations c ON c."appointmentId"=a.id
      LEFT JOIN appointment_disputes ad ON ad."appointmentId"=a.id
      WHERE a."${actor.role==='patient'?'patientId':'doctorId'}"=$1
      AND ($2::text IS NULL OR a.status::text=$2) AND ($3::timestamp IS NULL OR a."scheduledAt">=$3 OR $10::boolean AND COALESCE(((s."slotDate"+s."endTime"+CASE WHEN s."endTime"<=s."startTime" THEN INTERVAL '1 day' ELSE INTERVAL '0 day' END) AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'UTC',a."proposedEndAt",a."scheduledAt")>$3)
      AND ($4::timestamp IS NULL OR a."scheduledAt"<$4)
      AND ($5::text[] IS NULL OR a.id=ANY($5::text[]))
      AND $6::timestamptz IS NOT NULL
      AND ($7::text IS NULL OR POSITION(lower($7) IN lower(a.id))>0 OR POSITION(lower($7) IN lower(pc."chiefComplaint"))>0 OR POSITION(lower($7) IN lower(a.status::text))>0 OR EXISTS(SELECT 1 FROM patient_directory_entries de WHERE de.generation=(SELECT generation FROM patient_directory_state WHERE id=1) AND de."patientId"=a."patientId" AND POSITION(lower($7) IN lower(de.name))>0))
      AND ($8::text IS NULL OR $8='all' OR $8='logs' AND a.status IN ('completed','no_show','cancelled','rejected','rescheduled') OR $8='active' AND a.status IN ('approved','confirmed'))
      AND ($9::text IS NULL OR a.id=$9)`+expiring,
      values:[member.userId,requests?'pending':filter.status&& !['all','expired'].includes(filter.status)?filter.status:null,
        filter.dateFrom?new Date(filter.dateFrom+'T00:00:00+08:00'):null,filter.dateTo?new Date(new Date(filter.dateTo+'T00:00:00+08:00').getTime()+86400000):null,ids??null,new Date(page.at),filter.q??null,filter.view??null,filter.appointmentId??null,filter.overlap==='true'],
      order:requests?[{key:'createdAt',direction:'DESC',cast:'timestamp'},{key:'id',direction:'ASC',cast:'text'}]:
        [{key:'updatedAt',direction:'DESC',cast:'timestamp'},{key:'createdAt',direction:'DESC',cast:'timestamp'},{key:'id',direction:'ASC',cast:'text'}]});
    const selected=pageResult.items;
    const result=[],relationshipVisibility=new Map<string,boolean>();
    for(const row of selected) {
      const logs:LogRow[]=nested?await collectReadPages(input=>historyPage(actor,row.id,input,false)):[];
      const related:RelatedRow[]=nested?await collectReadPages(input=>relatedPage(actor,row,input)):[];
      if(nested)for(const relation of related){
        if(relation.id!==row.sourceAppointmentId&&relation.sourceAppointmentId!==row.id)continue;
        relation.statusLogs=(await collectReadPages(input=>historyPage(actor,relation.id,input,false))).reverse()
          .map(log=>({note:log.note,changedAt:log.changedAt.toISOString()}));
      }
      if(row.consultationType!=='in_person'&&!owners.payment)unavailable('PAYMENT');
      const financial=row.consultationType==='in_person'?null:await owners.payment!.byAppointment(row.id);
      if(financial&&(financial.appointmentId!==row.id||financial.billingLineageId!==row.billingLineageId||financial.associationVersion!==row.associationVersion||financial.patientAuthId!==row.patientAuthId||financial.doctorAuthId!==row.doctorAuthId))
        throw new DomainError(409,'APPOINTMENT_PAYMENT_READ_STALE','Payment association changed.');
      let video:Awaited<ReturnType<VideoRuntime['resource']>>|null=null;
      if(row.consultationType==='virtual'&&!['pending','pending_patient_confirmation','rejected'].includes(row.status)) {
        if(!owners.video)unavailable('VIDEO');
        video=await owners.video.resource({...actor,scopes:['video.resource.read'],resource:row.id},row.id);
        if(video.appointmentId!==row.id||video.associationVersion!==row.associationVersion)unavailable('VIDEO_ASSOCIATION');
      }
      const schedule=(r:CalendarFields)=>r.slotDate?{slotDate:r.slotDate,startTime:r.startTime!.slice(0,5),endTime:r.endTime!.slice(0,5)}:null;
      const relation=(r:RelatedRow)=>({id:r.id,status:r.status,scheduledAt:r.scheduledAt,proposedEndAt:r.proposedEndAt,updatedAt:r.updatedAt,cancellationReason:r.cancellationReason,scheduleSlot:schedule(r),statusLogs:r.statusLogs});
      const access=await appointmentAccessState(pool,row,page.at);
      const knownIdentities:string[]=[];
      const restricted=actor.role==='doctor'&&!access.identityUnlocked;
      relationshipVisibility.set(row.id,!restricted);
      const noIntake=restricted&&['locked','historical_only'].includes(access.state);
      const stored=(await pool.query('SELECT summary FROM appointment_intake_briefs WHERE "appointmentId"=$1',[row.id])).rows[0];
      const brief=stored?appointmentPayloadCrypto().decrypt(stored.summary,'appointment-brief:'+row.id) as {brief:string;payload:IntakePayload;concepts:Concept[]}:null;
      const summary=noIntake?null:brief?(restricted?restrictedBrief(brief.payload,brief.concepts,knownIdentities):brief.brief):null;
      const ehrState=process.env.VITAL_EHR_LIFECYCLE_ENABLED==='true'&&row.consultationType==='virtual'
        ?(await pool.query('SELECT l.state,l."diagnosisId",l."lastError",l."syncedAt",(SELECT w."ehrFollowUpId" FROM appointment_workflows w WHERE w."targetAppointmentId"=a.id AND w.kind=\'follow-up\' AND w.state=\'committed\' ORDER BY w."createdAt" DESC LIMIT 1) AS "followUpId" FROM appointments a LEFT JOIN appointment_ehr_lifecycle l ON l."appointmentId"=a.id WHERE a.id=$1',[row.id])).rows[0]:null;
      result.push({...((process.env.VITAL_EHR_LIFECYCLE_ENABLED==='true'&&row.consultationType==='virtual')?{ehrLifecycle:{canEditFinalDiagnosis:actor.role==='doctor'&&access.identityUnlocked&&row.status==='confirmed'&&!row.paperworkLockedAt&&!row.doctorConfirmedAt&&!row.reviewHold,canCreateVirtualFollowUp:actor.role==='doctor'&&row.status==='completed'&&ehrState?.state==='synced',followUpId:restricted?null:ehrState?.followUpId??null,state:ehrState?.state??'not_ready',diagnosisReady:!!ehrState?.diagnosisId,lastError:ehrState?.lastError??null,syncedAt:ehrState?.syncedAt??null}}:{}),access,completion:completionPermissions(row,actor.role,financial?.status==='paid'&&!financial.reviewRequired,Boolean(row.hasPendingCompletionProposal),clock()),id:row.id,version:row.version,patientId:restricted?null:row.patientId,doctorId:row.doctorId,patientAuthId:restricted?null:row.patientAuthId,doctorAuthId:row.doctorAuthId,
        canViewPatientName:true,patientNameAuthId:row.patientAuthId,specialty:row.specialty,status:row.status,consultationType:row.consultationType,scheduleSlotId:row.scheduleSlotId,
        scheduleSlot:schedule(row),sourceAppointmentId:row.sourceAppointmentId,appointmentKind:row.appointmentKind,followUpOfAppointmentId:row.followUpOfAppointmentId,
        patientRescheduleCount:row.patientRescheduleCount,doctorRescheduleCount:row.doctorRescheduleCount,cancellationReason:restricted?reviewText(row.cancellationReason,knownIdentities).text:row.cancellationReason,rejectionReason:restricted?reviewText(row.rejectionReason,knownIdentities).text:row.rejectionReason,
        ehrCaseId:restricted?null:row.ehrCaseId,scheduledAt:row.scheduledAt,proposedEndAt:row.proposedEndAt,createdAt:row.createdAt,updatedAt:row.updatedAt,
        doctorConfirmedAt:row.doctorConfirmedAt,patientConfirmedAt:row.patientConfirmedAt,completionDeadlineAt:row.completionDeadlineAt,autoCompletedAt:row.autoCompletedAt,paperworkLockedAt:row.paperworkLockedAt,
        rating:actor.role==='patient'&&row.status==='completed'&&row.ownRating!=null&&row.ownRating>=1&&row.ownRating<=5?{rating:row.ownRating,ratingVersion:row.ratingVersion??1,submittedAt:row.ratingSubmittedAt}:null,
        canRate:actor.role==='patient'&&row.status==='completed'&&row.ownRating==null&&(row.consultationType==='in_person'||row.ratingPaymentEligible===true),
        disputesEnabled:actor.role==='patient'&&process.env.VITAL_TRACE_DISPUTES_ENABLED==='true',
        reviewHold:row.reviewHold??false,
        resolutionMethod:actor.role==='patient'?(row.resolutionMethod??null):null,disputeRescheduleAvailable:actor.role==='patient'&&row.disputeRescheduleAvailable===true,
        traceCaseId:actor.role==='patient'?(row.traceCaseId??null):null,
        traceTicketId:actor.role==='patient'?(row.traceTicketId??null):null,
        traceTicketNumber:actor.role==='patient'?(row.traceTicketNumber??null):null,
        traceDisputeSeq:actor.role==='patient'?(row.traceDisputeSeq??null):null,
        disputeReason:actor.role==='patient'?(row.disputeReason??null):null,
        disputedAt:actor.role==='patient'?(row.disputedAt??null):null,
        proposedResolutionTag:actor.role==='patient'?(row.proposedResolutionTag??null):null,
        proposedExplanation:actor.role==='patient'?(row.proposedExplanation??null):null,
        acknowledgmentDeadlineAt:actor.role==='patient'?(row.acknowledgmentDeadlineAt??null):null,
        disputeStage:actor.role==='patient'?(row.disputeStage??1):1,
        disputeRejectionReason:actor.role==='patient'?(row.disputeRejectionReason??null):null,
        preConsultation:{summary,privacyWithheld:restricted&&(reviewText(row.chiefComplaint,knownIdentities).withheld||!isDeepStrictEqual(reviewIntake(row.opqrst,knownIdentities),row.opqrst)),chiefComplaint:noIntake?null:restricted?reviewText(row.chiefComplaint,knownIdentities).text:row.chiefComplaint??null,opqrst:noIntake?null:restricted?reviewIntake(row.opqrst,knownIdentities):row.opqrst??null},statusLogs:restricted?logs.map(l=>({...l,note:null})):logs,
        sourceAppointment:restricted?null:related.find(r=>r.id===row.sourceAppointmentId)?relation(related.find(r=>r.id===row.sourceAppointmentId)!):null,
        rescheduleProposals:restricted?[]:related.filter(r=>r.sourceAppointmentId===row.id).map(relation),followUpAppointments:restricted?[]:related.filter(r=>r.followUpOfAppointmentId===row.id).map(r=>({id:r.id,status:r.status})),
        payment:financial?{paymentProvider:financial.paymentProvider,status:financial.status,amount:financial.amount,checkoutUrl:restricted?null:financial.checkoutUrl,paidAt:financial.paidAt,refundEligible:financial.refundEligible}:null,
        meetingAvailability:row.consultationType==='in_person'?'not_required':video?.meetingAvailability??'not_created',
        consultation:row.sessionStartedAt||row.sessionEndedAt||video?{meetingProvider:video?.meetingProvider??null,meetingUrl:video?.meetingUrl??null,normalizedMeetingUrl:video?.normalizedMeetingUrl??null,
          meetingValidationStatus:video?.meetingValidationStatus??null,sessionStartedAt:row.sessionStartedAt??null,sessionEndedAt:row.sessionEndedAt??null}:null});
    }
    if(result.length){
      const current=(await pool.query<{id:string;version:number}>('SELECT id,version FROM appointments WHERE id=ANY($1::text[])',[selected.map(row=>row.id)])).rows;
      if(current.length!==selected.length||selected.some(row=>!current.some(now=>now.id===row.id&&now.version===row.version)))
        throw new DomainError(409,'APPOINTMENT_READ_CHANGED','Appointment changed during composition.');
    }
    await membership(pool,actor,requests?'doctor':actor.role);
    return {appointments:result,meta:pageResult.meta,children:Object.fromEntries(selected.map(row=>[row.id,{
      history:'historyRevision' in row&&row.historyRevision!=='d41d8cd98f00b204e9800998ecf8427e',
      relationships:relationshipVisibility.get(row.id)===true&&'relationshipsRevision' in row&&row.relationshipsRevision!=='d41d8cd98f00b204e9800998ecf8427e'}]))};
  }
  return {
    async list(actor:Actor,input:unknown={}){if(input&&typeof input==='object'&&'summary' in input)return appointmentSummaries(pool,actor,input,false,clock);return list(actor,input);},
    async listRequests(actor:Actor,input:unknown={}){if(input&&typeof input==='object'&&'summary' in input)return appointmentSummaries(pool,actor,input,true,clock);const result=await list(actor,input,true);return {requests:result.appointments,meta:result.meta,children:result.children};},
    async streamRequests(actor:Actor){
      requireScope(actor,'appointments.requests.read',actor.authId);const doctor=await membership(pool,actor,'doctor');
      const row=(await pool.query<{revision:string}>(`SELECT md5(COALESCE(string_agg(id||':'||version::text,',' ORDER BY id),'')) AS revision FROM appointments WHERE "doctorId"=$1 AND status='pending'`,[doctor.userId])).rows[0]!;
      await membership(pool,actor,'doctor');return{contractVersion:2 as const,doctorAuthId:actor.authId,revision:row.revision};
    },
    history:(actor:Actor,id:string,input:unknown={})=>historyPage(actor,id,input),
    async relationships(actor:Actor,id:string,input:unknown={}){
      const row=await authorizeItem(actor,id),source=(await pool.query<{sourceAppointmentId:string|null}>('SELECT "sourceAppointmentId" FROM appointments WHERE id=$1',[id])).rows[0]!;
      const visible=actor.role!=='doctor'||(await appointmentAccessState(pool,await readAppointment(pool,id),clock())).identityUnlocked;
      // Filter before counting/paging so privacy never leaves hidden rows in totals or cursors.
      const result=await relatedPage(actor,{...row,...source},input,visible);await authorizeItem(actor,id);
      if(actor.role==='doctor'&&visible!==(await appointmentAccessState(pool,await readAppointment(pool,id),clock())).identityUnlocked)
        throw new DomainError(409,'APPOINTMENT_READ_SNAPSHOT_CHANGED','Appointment access changed. Restart the read.');
      return result;
    },
    async dashboard(actor:Actor){requireScope(actor,'appointments.dashboard.read',actor.authId);const doctor=await membership(pool,actor);
      if(actor.role!=='doctor')unavailable('DASHBOARD_RECORDS_NOTIFICATIONS');
      return readDoctorDashboard(pool,doctor.userId,clock(),async ids=>(await list(actor,{},false,true,ids,true)).appointments,()=>membership(pool,actor,'doctor'));},
    availability:(actor:Actor,id:string,input:unknown={})=>availability(actor,id,input),
    async discovery(actor:Actor,input:unknown={}){
      requireScope(actor,'appointments.discovery.read',actor.authId);const patient=await membership(pool,actor,'patient');
      const f=z.object({doctorId:z.uuid().optional(),q:z.string().trim().max(160).optional(),specialty:z.string().trim().max(160).optional(),consultationType:z.enum(['virtual','in_person']).optional(),availableDate:dateOnly.optional(),departments:z.string().max(120).optional().transform(v=>v?z.array(z.uuid()).max(3).parse(v.split(',')):[]),availabilityFirst:z.enum(['true','false','bookable']).optional(),...readPageInput}).strict().parse(input);
      await directoryGeneration(pool);
      const revision=await discoveryRevision();
      const filters={doctorId:f.doctorId??null,q:f.q??null,specialty:f.specialty??null,consultationType:f.consultationType??null,availableDate:f.availableDate??null,departments:f.departments,availabilityFirst:f.availabilityFirst??'false'};
      const page=prepareReadPage(actor,'doctor-discovery',filters,f,clock);
      const bookableFirst=f.availabilityFirst==='bookable';
      const eligibleReviews=(doctorId: '$1' | 'd."userId"')=>`FROM feedback f JOIN appointments a ON a.id=f."appointmentId"
        WHERE COALESCE(f."doctorId",a."doctorId")=${doctorId} AND a.status='completed' AND f."ratingVersion"=2 AND f."starRating" BETWEEN 1 AND 5`;
      const pattern=f.q?'%'+f.q.replace(/[\\%_]/g,'\\$&')+'%':null;
      // Hash the matching doctors and slot values, independent of generation IDs and unrelated writes.
      const directoryQuery={sql:`SELECT d."userId" AS id,d."authId",d.specialty,d.department_external_id AS "departmentExternalId",
        d."availabilityType",de.name AS "directoryName",next_slot.id AS "nextSlotId",next_slot.version AS "nextSlotVersion",
        ${bookableFirst?`to_jsonb(next_slot) AS "bookableSlot", reviews.count AS "reviewCount", reviews.average AS "reviewAverage",
        CASE WHEN reviews.count='0' THEN '1' ELSE '0' END AS "reviewRank",`:''}
        CASE WHEN next_slot.at IS NULL THEN '1' ELSE '0' END AS "availabilityRank",next_slot.at::text AS "nextAt",COALESCE(array_position($3::text[],d.department_external_id),4)::text AS "departmentRank"
        FROM vital_doctors d JOIN vital_users u ON u.id=d."userId" AND u."authId"=d."authId"
        JOIN doctor_directory_state ds ON ds.id=1
        LEFT JOIN doctor_directory_entries de ON de."doctorId"=d."userId" AND de.generation=ds.generation AND de."authId"=d."authId"
        ${bookableFirst?`LEFT JOIN LATERAL (SELECT COUNT(*)::text AS count,AVG(f."starRating")::text AS average
          ${eligibleReviews('d."userId"')}) reviews ON TRUE`:''}
        LEFT JOIN LATERAL (SELECT s.id,s.version,(s."slotDate"+s."startTime") AS at,
          s."slotDate"::text AS "slotDate",s."startTime"::text AS "startTime",s."endTime"::text AS "endTime",
          s."consultationType",s."isPublished",'[]'::jsonb AS appointments
          FROM schedules s WHERE s."doctorId"=d."userId" AND s."isPublished"
         AND ($2::text IS NULL OR s."consultationType"::text IN ($2,'both')) AND ($7::date IS NULL OR s."slotDate"=$7)
         AND (s."slotDate"+s."endTime"+CASE WHEN s."endTime"<=s."startTime" THEN INTERVAL '1 day' ELSE INTERVAL '0 day' END) AT TIME ZONE 'Asia/Manila'>$5
         AND ($6::text='false' OR ((s."slotDate"+s."startTime") AT TIME ZONE 'Asia/Manila'>$5 AND ($6::text='bookable' OR $7::date IS NOT NULL OR s."slotDate"<=($5::timestamptz AT TIME ZONE 'Asia/Manila')::date+30)))
         ${bookableFirst?`AND (d."availabilityType"::text='both' OR s."consultationType"::text IN (d."availabilityType"::text,'both'))
         AND NOT EXISTS(SELECT 1 FROM appointments own WHERE own."doctorId"=d."userId" AND own."patientId"=$9
           AND own.status='pending' AND own."scheduledAt"=((s."slotDate"+s."startTime") AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'UTC')
         AND NOT EXISTS(SELECT 1 FROM appointments occupied LEFT JOIN schedules booked ON booked.id=occupied."scheduleSlotId"
           WHERE occupied."doctorId"=d."userId" AND occupied.status IN ('approved','confirmed')
           AND occupied."scheduledAt"<((s."slotDate"+s."endTime"+CASE WHEN s."endTime"<=s."startTime" THEN INTERVAL '1 day' ELSE INTERVAL '0 day' END) AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'UTC'
           AND COALESCE(((booked."slotDate"+booked."endTime"+CASE WHEN booked."endTime"<=booked."startTime" THEN INTERVAL '1 day' ELSE INTERVAL '0 day' END)
             AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'UTC',occupied."proposedEndAt",occupied."scheduledAt")
             >((s."slotDate"+s."startTime") AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'UTC')
         AND NOT EXISTS(SELECT 1 FROM slot_reservations hold WHERE hold."doctorId"=d."userId" AND hold.status='reserved'
           AND hold."leaseUntil">$5::timestamptz AT TIME ZONE 'UTC'
           AND hold."endsAt">((s."slotDate"+s."startTime") AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'UTC'
           AND hold."startsAt"<((s."slotDate"+s."endTime"+CASE WHEN s."endTime"<=s."startTime" THEN INTERVAL '1 day' ELSE INTERVAL '0 day' END)
             AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'UTC')`:''}
         AND NOT EXISTS(SELECT 1 FROM appointments a WHERE a."scheduleSlotId"=s.id AND a.status IN ('approved','confirmed')) ORDER BY s."slotDate",s."startTime",s.id LIMIT 1) next_slot ON TRUE
        WHERE d."isDoctorOnboardingComplete"=true AND u.role='doctor' AND ($1::text IS NULL OR d.specialty ILIKE '%'||$1||'%')
        AND ($2::text IS NULL OR d."availabilityType"::text IN ($2,'both')) AND (cardinality($3::text[])=0 OR d.department_external_id=ANY($3::text[]))
        AND ($8::text IS NULL OR d."userId"=$8) AND ($7::date IS NULL OR next_slot.at IS NOT NULL)
        AND ($4::text IS NULL OR de.name ILIKE $4 OR d.specialty ILIKE $4 OR EXISTS(SELECT 1 FROM hospital_affiliations h WHERE h."doctorId"=d."userId" AND h."hospitalName" ILIKE $4))`,
        values:[f.specialty??null,f.consultationType??null,f.departments,pattern,new Date(page.at),filters.availabilityFirst,f.availableDate??null,f.doctorId??null,...(bookableFirst?[patient.userId]:[])],
        order:bookableFirst?[{key:'availabilityRank',direction:'ASC',cast:'text'},{key:'nextAt',direction:'ASC',cast:'timestamp'},{key:'reviewRank',direction:'ASC',cast:'text'},{key:'id',direction:'ASC',cast:'text'}]:
          f.availabilityFirst==='true'?[{key:'availabilityRank',direction:'ASC',cast:'text'},{key:'nextAt',direction:'ASC',cast:'timestamp'},{key:'departmentRank',direction:'ASC',cast:'text'},{key:'id',direction:'ASC',cast:'text'}]:[{key:'specialty',direction:'ASC',cast:'text'},{key:'id',direction:'ASC',cast:'text'}]} satisfies Parameters<typeof readCollectionPage>[2];
      const doctors=await readCollectionPage<{id:string;departmentExternalId:string|null;bookableSlot?:SlotRow|null;reviewCount?:string;reviewAverage?:string|null}>(pool,page,directoryQuery);
      const results=[];
      for(const d of doctors.items){
        const doctor=await doctorDetails(d.id);
        const summary=bookableFirst?{count:d.reviewCount,average:d.reviewAverage??null}:(await pool.query<{count:string;average:string|null}>(
          `SELECT COUNT(*)::text AS count,AVG(f."starRating")::text AS average ${eligibleReviews('$1')}`,[d.id])).rows[0]!;
        const earliest=bookableFirst?d.bookableSlot:(await pool.query<SlotRow>(`SELECT s.id,s.version,s."slotDate"::text,s."startTime"::text,s."endTime"::text,s."consultationType",s."isPublished",'[]'::jsonb AS appointments
          FROM schedules s WHERE s."doctorId"=$1 AND s."isPublished" AND ($2::date IS NULL OR s."slotDate"=$2::date)
          AND ($3::text IS NULL OR s."consultationType"::text IN ($3,'both')) AND ($5::boolean=false OR ((s."slotDate"+s."startTime") AT TIME ZONE 'Asia/Manila'>$4::timestamptz AND ($2::date IS NOT NULL OR s."slotDate"<=($4::timestamptz AT TIME ZONE 'Asia/Manila')::date+30)))
          AND (s."slotDate"+s."endTime"+CASE WHEN s."endTime"<=s."startTime" THEN INTERVAL '1 day' ELSE INTERVAL '0 day' END) AT TIME ZONE 'Asia/Manila'>$4::timestamptz
          AND NOT EXISTS(SELECT 1 FROM appointments a WHERE a."scheduleSlotId"=s.id AND a.status IN ('approved','confirmed'))
 ORDER BY s."slotDate",s."startTime",s.id LIMIT 1`,
          [d.id,f.availableDate??null,f.consultationType??null,new Date(page.at),f.availabilityFirst==='true'])).rows[0];
        const first=earliest?serializeReadSlot(earliest,page.at,true):null;
        results.push({...doctor,...(f.departments.length?{departmentExternalId:d.departmentExternalId}:{}),starRating:summary.average===null?0:Number(summary.average),reviewCount:z.coerce.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).parse(summary.count),
          earliestSlot:first?{id:first.id,date:first.slotDate,startTime:first.startTime,endTime:first.endTime,endsNextDay:first.endsNextDay,consultationType:first.consultationType,consultationTypeLabel:first.consultationTypeLabel}:null});
      }
      if(await discoveryRevision()!==revision){
        const validation=prepareReadPage(actor,'doctor-discovery',filters,{limit:1,cursor:doctors.meta.validationCursor},clock);
        await readCollectionPage(pool,validation,directoryQuery);
      }
      await membership(pool,actor,'patient');return {doctors:results,meta:doctors.meta};
    },
    async schedules(actor:Actor,input:unknown={}){if(input&&typeof input==='object'&&'view' in input)return doctorCalendar(pool,actor,input,clock);requireScope(actor,'appointments.schedule.read',actor.authId);const d=await membership(pool,actor,'doctor');
      const qr=(await pool.query('SELECT EXISTS(SELECT 1 FROM doctor_qr_codes WHERE "doctorId"=$1 AND "isActive"=true) AS active',[d.userId])).rows[0];
      const result=await slots(actor,d.userId,input);await membership(pool,actor,'doctor');
      return {doctor:{specialty:d.specialty??null,availabilityType:d.availabilityType??null,hasActivePaymentQr:qr.active},slots:result.items,meta:result.meta};},
    patientRatings:(actor:Actor,id:string,input:unknown={})=>patientDoctorRatings(pool,actor,id,input,clock),
    async blocks(actor:Actor,input:unknown={}){requireScope(actor,'appointments.blocks.read',actor.authId);const member=await membership(pool,actor,'doctor');
      const result=await blocksPage(actor,member.userId,input);await membership(pool,actor,'doctor');return {blocks:result.items.map(({id,version,startDate,endDate,weekday})=>({id,version,startDate,endDate,weekday})),meta:result.meta};},
    async bookings(actor:Actor,id:string,input:unknown={}){requireScope(actor,'appointments.schedule.read',id);const member=await membership(pool,actor,'doctor');
      const query=paging.parse(input),page=prepareReadPage(actor,'schedules:'+id+':bookings',{},query,clock);
      const result=await readCollectionPage<SlotBooking>(pool,page,{sql:`SELECT a.id,a.status,a."consultationType",NULL::text AS "patientId" FROM schedules s JOIN appointments a ON a."scheduleSlotId"=s.id
        WHERE s.id=$1 AND s."doctorId"=$2 AND a.status::text=ANY($3::text[])`,values:[z.uuid().parse(id),member.userId,active],order:[{key:'id',direction:'ASC',cast:'text'}]});
      await membership(pool,actor,'doctor');return{...result,items:result.items.map(item=>({...item,patientId:null}))};},
  };
  async function discoveryRevision(){
    return(await pool.query<{revision:string}>(`SELECT md5(jsonb_build_array(generation,"requestedVersion","calendarVersion")::text) AS revision FROM doctor_directory_state WHERE id=1`)).rows[0]!.revision;
  }
  async function doctorDetails(id:string){
    const doctor=(await pool.query<DoctorRow>(`SELECT d."userId" AS id,d."authId",d.specialty,d.bio,d.education,d."availabilityType",d."virtualFee"::text,d."inPersonFee"::text,d."starRating",
      COALESCE((SELECT jsonb_agg(h."hospitalName" ORDER BY h.id) FROM hospital_affiliations h WHERE h."doctorId"=d."userId"),'[]'::jsonb) AS hospitals
      FROM vital_doctors d JOIN vital_users u ON u.id=d."userId" AND u."authId"=d."authId" WHERE d."userId"=$1 AND d."isDoctorOnboardingComplete"=true AND u.role='doctor'`,[id])).rows[0];
    if(!doctor)throw new DomainError(404,'APPOINTMENT_DOCTOR_NOT_FOUND','Doctor not found.');
    return {...doctor,availabilityTypeLabel:doctor.availabilityType==='both'?'Virtual and in-person':label(doctor.availabilityType??'virtual')};
  }
  async function availability(actor:Actor,id:string,input:unknown={}){
    z.uuid().parse(id);requireScope(actor,'appointments.discovery.read',id);await membership(pool,actor,'patient');
    const query=z.object({...readPageInput,limit:z.coerce.number().int().min(1).max(50).default(20),view:z.enum(['calendar','page']).optional(),availableOnly:z.literal('true').optional(),consultationType:z.enum(['virtual','in_person']).optional(),dateFrom:dateOnly.optional(),dateTo:dateOnly.optional(),collection:z.enum(['slots','dateBlocks']).default('slots')}).strict().parse(input),doctor=await doctorDetails(id);
    if(query.view&&(!query.dateFrom||!query.dateTo||query.dateFrom>query.dateTo||Date.parse(query.dateTo)-Date.parse(query.dateFrom)>=31*86400000))throw new DomainError(400,'APPOINTMENT_CALENDAR_RANGE_INVALID','Choose one calendar month.');
    if(query.view==='calendar'){
      const days=(await pool.query(`SELECT GREATEST(s."slotDate",$2::date)::text AS date,CASE WHEN ((s."slotDate"+s."startTime") AT TIME ZONE 'Asia/Manila')<=$5 THEN 'expired'
        WHEN EXISTS(SELECT 1 FROM appointments a WHERE a."scheduleSlotId"=s.id AND a.status IN ('approved','confirmed')) THEN 'booked'
        WHEN EXISTS(SELECT 1 FROM appointments a JOIN vital_patients p ON p."userId"=a."patientId" WHERE a."scheduleSlotId"=s.id AND a.status='pending' AND p."authId"=$4) THEN 'pending' ELSE 'available' END AS status,COUNT(*)::int AS count
        FROM schedules s WHERE s."doctorId"=$1 AND s."isPublished" AND s."slotDate"+s."endTime"+CASE WHEN s."endTime"<=s."startTime" THEN INTERVAL '1 day' ELSE INTERVAL '0 day' END>$2::date AND s."slotDate"<$3::date+1 GROUP BY 1,2 ORDER BY 1,2`,[id,query.dateFrom,query.dateTo,actor.authId,new Date(clock())])).rows;
      await membership(pool,actor,'patient');return{view:'calendar' as const,doctor,days,dateBlocks:[]};
    }
    const pageArgs={limit:query.limit,...(query.availableOnly?{availableOnly:query.availableOnly}:{}),...(query.consultationType?{consultationType:query.consultationType}:{}),...(query.cursor?{cursor:query.cursor}:{}),...(query.dateFrom?{dateFrom:query.dateFrom}:{}),...(query.dateTo?{dateTo:query.dateTo}:{})};
    if(query.collection==='dateBlocks'){
      const result=await blocksPage(actor,id,pageArgs,true);await membership(pool,actor,'patient');
      return {doctor,slots:[],dateBlocks:[],meta:result.meta,collection:query.collection};
    }
    const result=await slots(actor,id,pageArgs,true),calendar=[];
    const ownPending = new Set((await pool.query<{scheduleSlotId:string}>(`SELECT "scheduleSlotId" FROM appointments WHERE "patientId"=(SELECT "userId" FROM vital_patients WHERE "authId"=$1) AND "scheduleSlotId"=ANY($2::text[]) AND status='pending'`,[actor.authId,result.items.map(s=>s.id)])).rows.map(r=>r.scheduleSlotId));
    for(const s of result.items){
      const isBlocked=false;
      calendar.push({...s,hasOwnPendingRequest:ownPending.has(s.id),isBlocked,isSelectable:s.isSelectable&&!isBlocked&&!ownPending.has(s.id)});
    }
    if(await calendarRevision(id,pageArgs)!==result.meta.calendarRevision)throw new DomainError(409,'APPOINTMENT_READ_SNAPSHOT_CHANGED','Calendar changed during composition.');
    await membership(pool,actor,'patient');return {doctor,slots:calendar,dateBlocks:[],meta:result.meta,collection:query.collection};
  }
}
export type AppointmentReads=ReturnType<typeof createAppointmentReads>;
export type AppointmentReadSnapshot=Extract<Awaited<ReturnType<AppointmentReads['listRequests']>>,{requests:unknown}>['requests'][number];
