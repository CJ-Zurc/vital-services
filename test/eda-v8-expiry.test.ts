import test from 'node:test';import assert from 'node:assert/strict';import {requestOrAppointmentExpired,appointmentExpired} from '../src/eda/modules/appointment/appointment-contracts.js';
test('v8 request cutoff uses start while accepted consultation expiry retains end',()=>{
 const scheduledAt=new Date('2026-12-03T15:30:00Z'),slotEndsAt=new Date('2026-12-03T16:30:00Z');
 for(const status of ['pending','pending_patient_confirmation']){assert.equal(requestOrAppointmentExpired({status,scheduledAt,slotEndsAt},scheduledAt.getTime()-1),false);assert.equal(requestOrAppointmentExpired({status,scheduledAt,slotEndsAt},scheduledAt.getTime()),true);}
 for(const status of ['approved','confirmed'])assert.equal(requestOrAppointmentExpired({status,scheduledAt,slotEndsAt},scheduledAt.getTime()),false);
 assert.equal(appointmentExpired({scheduledAt,slotEndsAt},slotEndsAt.getTime()),true);
});
