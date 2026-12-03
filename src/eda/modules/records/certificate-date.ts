import {z} from 'zod';
/** Appointment-linked certificates always describe that visit, not the signing date. */
export function certificateConsultationDate(supplied:string|null|undefined,scheduledAt:Date|null,issuedAt:Date){
 if(!scheduledAt&&supplied)return z.iso.date().parse(supplied);
 const instant=scheduledAt??issuedAt;
 if(!Number.isFinite(instant.getTime()))throw Error('CERTIFICATE_CONSULTATION_DATE_INVALID');
 return new Date(instant.getTime()+8*3600000).toISOString().slice(0,10);
}
