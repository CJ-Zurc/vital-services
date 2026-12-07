import {effectiveCompletionDeadline} from './appointment-contracts.js';
export function completionPermissions(row:{status:string;consultationType:string;scheduledAt:Date;proposedEndAt:Date|null;completionDeadlineAt:Date|null;doctorConfirmedAt:Date|null;patientConfirmedAt:Date|null;paperworkLockedAt:Date|null;reviewHold?:boolean},role:string,paid:boolean,pendingProposal:boolean,now:number){
 const awaitingDoctorCompletion=row.consultationType==='virtual'&&row.status==='confirmed'&&!row.doctorConfirmedAt;
 const base=row.status==='confirmed'&&row.scheduledAt.getTime()<=now&&!row.reviewHold&&!pendingProposal;
 const canConfirmDone=base&&(row.consultationType==='in_person'?role==='doctor':paid&&effectiveCompletionDeadline(row).getTime()>now&&(role==='patient'?Boolean(row.doctorConfirmedAt)&&!row.patientConfirmedAt:role==='doctor'&&!row.doctorConfirmedAt&&!row.paperworkLockedAt));
 return {canConfirmDone,awaitingDoctorCompletion};
}
