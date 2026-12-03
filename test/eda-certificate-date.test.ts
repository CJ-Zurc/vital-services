import test from 'node:test';
import assert from 'node:assert/strict';
import {certificateConsultationDate} from '../src/eda/modules/records/certificate-date.js';
import {createCertificatePdfBuffer} from '../src/eda/modules/records/pdf.js';
test('certificates use the linked Philippine visit date instead of signing or browser dates',()=>{
 const issued=new Date('2026-12-03T12:00:00Z');
 assert.equal(certificateConsultationDate(null,new Date('2026-12-01T16:30:00Z'),issued),'2026-12-02');
 assert.equal(certificateConsultationDate('2026-11-01',new Date('2026-12-01T15:59:00Z'),issued),'2026-12-01');
 assert.equal(certificateConsultationDate(null,new Date('2026-11-30T16:00:00Z'),issued),'2026-12-01');
 assert.equal(certificateConsultationDate('2026-11-20',null,issued),'2026-11-20');
 assert.throws(()=>certificateConsultationDate(null,new Date('invalid'),issued),/CERTIFICATE_CONSULTATION_DATE_INVALID/);
});
test('new certificates cannot silently render without their consultation date',async()=>{
 for(const templateVersion of ['bgh-capstone-v2','bgh-capstone-v3']){
 const input={templateVersion,accessCode:'SYNTHETIC',patientName:'Synthetic Patient',doctorName:'Synthetic Doctor',doctorLicense:'TEST-PRC',issuedAt:new Date('2026-12-03T12:00:00Z'),purpose:'Synthetic verification',diagnosis:'Synthetic finding'};
 await assert.rejects(createCertificatePdfBuffer(input),/CERTIFICATE_CONSULTATION_DATE_REQUIRED/);
 await assert.rejects(createCertificatePdfBuffer({...input,consultationDate:new Date('invalid')}),/CERTIFICATE_CONSULTATION_DATE_REQUIRED/);
 }
});
