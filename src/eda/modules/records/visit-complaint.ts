export type VisitComplaint = { state:'recorded'|'not_recorded'|'unavailable'; text:string|null };
const object=(value:unknown):Record<string,unknown>|null=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;
/** Only attested evidence for the snapshot's patient and case can describe this visit. */
export function savedVisitComplaint(ehr:unknown,caseId:string|null,patientId:string|null):VisitComplaint{
 const unavailable:VisitComplaint={state:'unavailable',text:null};const source=object(ehr);
 if(!source||!caseId||!patientId||!Array.isArray(source.encounters))return unavailable;
 const matches=source.encounters.map(object).filter(row=>row?.case_id===caseId);
 if(matches.length!==1)return unavailable;
 const visit=matches[0]!;
 if(visit.patient_id!==patientId||!Array.isArray(visit.chief_complaints))return unavailable;
 const texts:string[]=[];
 for(const raw of visit.chief_complaints){const row=object(raw);
  if(!row||('case_id'in row&&row.case_id!==caseId)||typeof row.description!=='string')return unavailable;
  if(row.description.trim())texts.push(row.description.trim());
 }
 return texts.length?{state:'recorded',text:texts.join('\n')}:{state:'not_recorded',text:null};
}
