import test from 'node:test';
import assert from 'node:assert/strict';
import {savedVisitComplaint} from '../src/eda/modules/records/visit-complaint.js';
test('saved visit complaints bind patient and case and distinguish absent evidence',()=>{
 const visit={case_id:'case',patient_id:'patient',chief_complaints:[{description:'Recorded headache'}]};
 const read=(encounters:unknown)=>savedVisitComplaint({encounters},'case','patient');
 assert.deepEqual(read([visit]),{state:'recorded',text:'Recorded headache'});
 assert.deepEqual(read([{...visit,chief_complaints:[]}]),{state:'not_recorded',text:null});
 for(const encounters of [[],[ {...visit,case_id:'other'} ],[{...visit,patient_id:'other'}],[{...visit,chief_complaints:undefined}],[visit,visit],[{...visit,chief_complaints:[{case_id:'other',description:'Wrong visit'}]}]])assert.equal(read(encounters).state,'unavailable');
});
