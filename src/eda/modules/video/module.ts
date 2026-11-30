import type { Pool } from 'pg';
import { DomainError,requireScope,type Actor } from '../../contracts/actor.js';
import type { VideoAuthority,VideoAssociations } from './contracts.js';
export const meetAutomationRetired=()=>{throw new DomainError(410,'MEET_AUTOMATION_RETIRED','Refresh VITAL and paste a Google Meet link manually.');};
function fail(status:number,code:string):never{throw new DomainError(status,'VIDEO_'+code,'Meeting resource unavailable.');}
export function createVideoModule(pool:Pool,authority:VideoAuthority,associations:VideoAssociations){
  return {
    associations,
    async resource(actor:Actor,id:string){requireScope(actor,'video.resource.read',id);const context=await authority.appointment(actor,id);
      const row=context.videoResourceId?(await pool.query(`SELECT * FROM video_resources WHERE id=$1`,[context.videoResourceId])).rows[0]
        :(await pool.query(`SELECT * FROM video_resources WHERE "appointmentId"=$1 AND "doctorId"=$2 AND "associationVersion"=$3`,[id,context.doctorId,context.associationVersion])).rows[0];
      if(row&&context.videoResourceId&&(row.doctorId!==context.doctorId||row.billingLineageId!==context.billingLineageId))fail(409,'ASSOCIATION_MISMATCH');
      const visible=row&&!row.preparedWorkflowId&&!row.retiredAt?row:undefined;
      const meetingAvailability = context.consultationType!=='virtual'?'not_required':visible?'ready':row?.preparedWorkflowId?'processing':['pending','pending_patient_confirmation','rejected','cancelled','rescheduled'].includes(context.status)?'not_created':'needs_attention';
      return{meetingAvailability,appointmentId:id,resourceId:visible?.id??null,version:visible?.version??0,associationVersion:context.associationVersion,meetingProvider:visible?.provider??null,meetingUrl:visible?.meetingUrl??null,normalizedMeetingUrl:visible?.normalizedMeetingUrl??null,meetingUrlHash:visible?.meetingUrlHash??null,meetingValidationStatus:visible?.validationStatus==='validated'?'valid':visible?.validationStatus??null,meetingLinkGeneratedAt:visible?.linkGeneratedAt?.toISOString()??null,meetingLinkSavedAt:visible?.linkSavedAt?.toISOString()??null};
    },
    async tick(){await associations.recover();return{processed:true};},
  };
}
