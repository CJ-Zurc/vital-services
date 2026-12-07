import {appointmentTiming,paperworkExpired,completionTooEarly} from './timing-policy.js';
import {effectiveCompletionDeadline,requestOrAppointmentExpired} from './appointment-contracts.js';
export function completionPermissions(row:{status:string;consultationType:string;scheduledAt:Date;proposedEndAt:Date|null;slotEndsAt?:Date|null;completionDeadlineAt:Date|null;doctorConfirmedAt:Date|null;patientConfirmedAt:Date|null;paperworkLockedAt:Date|null;reviewHold?:boolean},role:string,paid:boolean,pendingProposal:boolean,now:number){
 const awaitingDoctorCompletion=row.consultationType==='virtual'&&row.status==='confirmed'&&!row.doctorConfirmedAt;
 const base=row.status==='confirmed'&&!completionTooEarly(row.scheduledAt,now)&&!row.reviewHold&&!pendingProposal;
 const canConfirmDone=base&&(row.consultationType==='in_person'?role==='doctor':paid&&!paperworkExpired(effectiveCompletionDeadline(row),now)&&(role==='patient'?Boolean(row.doctorConfirmedAt)&&!row.patientConfirmedAt:role==='doctor'&&!row.doctorConfirmedAt&&!row.paperworkLockedAt));
 const timing=appointmentTiming(),end=row.slotEndsAt??row.proposedEndAt??row.scheduledAt;
 const joinAvailableAt=new Date(row.scheduledAt.getTime()-timing.minutes.JOIN_LEAD*60000).toISOString();
 return {canConfirmDone,awaitingDoctorCompletion,timing,joinAvailableAt,joinWindowOpen:!timing.enabled.JOIN_WINDOW||now>=Date.parse(joinAvailableAt),
  isExpired:requestOrAppointmentExpired(row,now),canMarkNoShow:role==='doctor'&&row.consultationType==='in_person'&&row.status==='confirmed'&&!row.reviewHold&&!pendingProposal&&(!timing.enabled.NO_SHOW_TIME||now>=end.getTime()+timing.minutes.NO_SHOW_GRACE*60000)};
}
