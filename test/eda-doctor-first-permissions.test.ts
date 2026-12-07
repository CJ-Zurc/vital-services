import test from 'node:test';
import assert from 'node:assert/strict';
import {completionPermissions} from '../src/eda/modules/appointment/completion-permissions.js';
const now=Date.now(),row={status:'confirmed',consultationType:'virtual',scheduledAt:new Date(now-1000),proposedEndAt:new Date(now+1000),completionDeadlineAt:new Date(now+86400000),doctorConfirmedAt:null as Date|null,patientConfirmedAt:null as Date|null,paperworkLockedAt:null as Date|null};
test('role-specific completion permissions require doctor first without granting clinical access',()=>{
 const permissions=completionPermissions(row,'patient',true,false,now);assert.equal(permissions.canConfirmDone,false);assert.equal(permissions.awaitingDoctorCompletion,true);assert.equal(permissions.timing.demo,false);
 assert.equal(completionPermissions(row,'doctor',true,false,now).canConfirmDone,true);
 const acknowledged={...row,doctorConfirmedAt:new Date(now-1),paperworkLockedAt:new Date(now-1)};
 assert.equal(completionPermissions(acknowledged,'patient',true,false,now).canConfirmDone,true);
 assert.equal(completionPermissions(acknowledged,'doctor',true,false,now).canConfirmDone,false);
 for(const scenario of [{...acknowledged,patientConfirmedAt:new Date(now)},{...acknowledged,reviewHold:true},{...acknowledged,status:'completed'},{...acknowledged,completionDeadlineAt:new Date(now)}])assert.equal(completionPermissions(scenario,'patient',true,false,now).canConfirmDone,false);
 assert.equal(completionPermissions(acknowledged,'patient',false,false,now).canConfirmDone,false);
 assert.equal(completionPermissions(acknowledged,'patient',true,true,now).canConfirmDone,false);
 assert.equal(completionPermissions({...row,consultationType:'in_person'},'patient',false,false,now).canConfirmDone,false);
 assert.equal(completionPermissions({...row,consultationType:'in_person'},'doctor',false,false,now).canConfirmDone,true);
});
