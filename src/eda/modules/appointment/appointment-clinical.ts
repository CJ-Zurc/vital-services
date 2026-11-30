import { reviewText } from './review-sanitizer.js';
import { appointmentAccessState, knownReviewIdentities } from './appointment-access.js';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { DomainError, requireScope, type Actor } from '../../contracts/actor.js';
import { appointmentOwn, membership, readAppointment } from './appointment.js';
import { type AppointmentCommand, type AppointmentRow } from './appointment-contracts.js';

export function complaintEditable(_row: AppointmentRow, _now: number) { return false; }

export async function complaintHistory(tx: PoolClient, actor: Actor, id: string, raw: unknown, now: number) {
  requireScope(actor, 'appointments.intake.read', id);
  await membership(tx, actor);
  const row = await readAppointment(tx, id); appointmentOwn(actor, row);
  const { offset } = z.object({ offset: z.coerce.number().int().min(0).max(100000).default(0) }).strict().parse(raw);
  const current = (await tx.query('SELECT "chiefComplaint" FROM pre_consultations WHERE "appointmentId"=$1', [id])).rows[0];
  const rows = (await tx.query(`SELECT id,"previousText","currentText","doctorAuthId","changedAt","appointmentVersion"
    FROM chief_complaint_history WHERE "appointmentId"=$1 ORDER BY "changedAt" DESC,id DESC LIMIT 21 OFFSET $2`, [id, offset])).rows;
  const restricted = actor.role === 'doctor' && !(await appointmentAccessState(tx,row,now)).identityUnlocked;
  const identities = restricted ? await knownReviewIdentities(tx,id) : [];
  return { appointmentId: id, version: row.version, chiefComplaint: restricted ? reviewText(current?.chiefComplaint,identities).text : current?.chiefComplaint ?? null,
    canEdit: false,
    history: rows.slice(0, 20).map(change => restricted ? {...change,previousText:reviewText(change.previousText,identities).text,currentText:reviewText(change.currentText,identities).text} : change), nextOffset: rows.length > 20 ? offset + 20 : null };
}

export async function updateComplaint(tx: PoolClient, actor: Actor, id: string, _meta: AppointmentCommand, _raw: unknown, _now: number) {
  requireScope(actor, 'appointments.intake.write', id);
  if(actor.role!=='doctor')throw new DomainError(403,'APPOINTMENT_DOCTOR_REQUIRED','Assigned doctor required.');
  await membership(tx, actor, 'doctor');
  const row = await readAppointment(tx, id); appointmentOwn(actor, row);
  throw new DomainError(410, 'APPOINTMENT_COMPLAINT_EDITING_RETIRED', 'Chief complaints are patient-reported and cannot be edited by doctors.');
}

export async function adminRatings(tx: PoolClient, actor: Actor, doctorAuthId: string, raw: unknown) {
  z.uuid().parse(doctorAuthId); requireScope(actor, 'appointments.ratings.admin.read', doctorAuthId);
  if (actor.role !== 'admin' || !(await tx.query(`SELECT a."userId" FROM vital_admins a JOIN vital_users u
    ON u.id=a."userId" AND u."authId"=a."authId" AND u.role='admin' WHERE a."authId"=$1`, [actor.authId])).rows.length)
    throw new DomainError(403, 'APPOINTMENT_ADMIN_REQUIRED', 'Current administrator membership required.');
  const { page, pageSize } = z.object({ page: z.coerce.number().int().min(1).max(100000).default(1), pageSize: z.coerce.number().int().min(1).max(50).default(10) }).strict().parse(raw);
  const doctor = (await tx.query('SELECT "userId" FROM vital_doctors WHERE "authId"=$1', [doctorAuthId])).rows[0];
  if (!doctor) throw new DomainError(404, 'DOCTOR_NOT_FOUND', 'Doctor not found.');
  const source = `FROM feedback f JOIN appointments a ON a.id=f."appointmentId" JOIN vital_patients p ON p."userId"=f."patientId"
    WHERE COALESCE(f."doctorId",a."doctorId")=$1 AND a.status='completed' AND f."ratingVersion"=2 AND f."starRating" BETWEEN 1 AND 5`;
  const summary = (await tx.query(`SELECT COUNT(*)::int AS total,COALESCE(AVG(f."starRating"),0)::float AS average ${source}`, [doctor.userId])).rows[0];
  const items = (await tx.query(`SELECT f.id,f."appointmentId",p."authId" AS "patientAuthId",f."starRating" AS rating,f."friendlinessAttitude",f.professionalism,f.explanation,f."careServices",f."submittedAt" ${source}
    ORDER BY f."submittedAt" DESC,f.id DESC LIMIT $2 OFFSET $3`, [doctor.userId, pageSize, (page - 1) * pageSize])).rows;
  return { items, total: summary.total, average: summary.average, page, pageSize };
}
