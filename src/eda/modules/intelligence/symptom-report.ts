import {DomainError} from '../../contracts/actor.js';
import {z} from 'zod';
import type {Pool,PoolClient} from 'pg';
import {reportingBucket} from './reporting-buckets.js';
export const symptomRange=z.object({from:z.iso.date(),to:z.iso.date(),interval:z.enum(['daily','weekly','monthly']).default('weekly'),view:z.enum(['recognition','corrections']).default('recognition')}).strict().refine(r=>r.from<=r.to&&(Date.parse(r.to)-Date.parse(r.from))/86400000<=365,'Choose at most 366 Philippine calendar days.');
type Totals={submissions:number;analyzed:number;failed:number;noMatch:number;comparable:number;corrected:number;legacy:number;pending:number;skipped:number;unavailable:number};
export type RawSymptomReport={totals:Totals;series:{date:string;submissions:number;analyzed:number}[];facts:{id:string;name:string;action:string;count:number}[];versions:Record<string,string>[]};
const hidden=(n:number)=>n>0&&n<5;
export function discloseSymptoms(raw:RawSymptomReport){
 // Totals, denominator complements and time buckets share one disclosure decision.
 const complementValues=[...Object.values(raw.totals),raw.totals.comparable-raw.totals.corrected,raw.totals.analyzed-raw.totals.noMatch,raw.totals.submissions-raw.totals.legacy,...raw.series.flatMap(r=>[r.submissions,r.analyzed,r.submissions-r.analyzed])];
 const withhold=complementValues.some(hidden);
 const count=(n:number)=>hidden(n)||withhold&&n>0?null:n;
 const totals=Object.fromEntries(Object.entries(raw.totals).map(([key,n])=>[key,key==="submissions"?n:count(n)]));
 const rows=(action:string,denominator:number)=>raw.facts.filter(f=>f.action===action&&!hidden(f.count)).sort((a,b)=>b.count-a.count||a.id.localeCompare(b.id)).slice(0,10).map(f=>({id:f.id,name:f.name,count:f.count,percentage:!withhold&&denominator?f.count/denominator:null}));
 return{totals,coverage:!withhold&&raw.totals.submissions?raw.totals.analyzed/raw.totals.submissions:null,correctionRate:!withhold&&raw.totals.comparable?raw.totals.corrected/raw.totals.comparable:null,
  series:raw.series.map(r=>({date:r.date,submissions:r.submissions,analyzed:count(r.analyzed)})),
  recognized:rows('recognized',raw.totals.analyzed),additions:rows('addition',raw.totals.comparable),removals:rows('removal',raw.totals.comparable),changes:rows('change',raw.totals.comparable),
  hiddenCategories:raw.facts.some(f=>hidden(f.count)),suppressionThreshold:5,complementaryValuesWithheld:withhold};
}
async function aggregate(db:PoolClient,range:z.infer<typeof symptomRange>):Promise<RawSymptomReport>{
 const args=[range.from,range.to,range.interval];
 const eligible=`s."reportDate" BETWEEN $1::date AND $2::date AND s."expiresAt">NOW() AND NOT s.synthetic AND s.status<>'excluded'`;
 const days=(await db.query(`SELECT s."reportDate"::text AS date,COUNT(*)::int AS submissions,
 COUNT(*) FILTER(WHERE e.outcome='succeeded')::int AS analyzed,COUNT(*) FILTER(WHERE e.outcome='failed')::int AS failed,
 COUNT(*) FILTER(WHERE e.outcome='succeeded' AND e."recognizedCount"=0)::int AS "noMatch",
 COUNT(*) FILTER(WHERE e.comparable)::int AS comparable,COUNT(*) FILTER(WHERE e.corrected)::int AS corrected,
 COUNT(*) FILTER(WHERE e."submissionId" IS NULL)::int AS legacy,COUNT(*) FILTER(WHERE e.outcome='pending')::int AS pending,
 COUNT(*) FILTER(WHERE e.outcome='skipped')::int AS skipped,COUNT(*) FILTER(WHERE e.outcome='unavailable')::int AS unavailable
 FROM ai_submissions s LEFT JOIN ai_symptom_evidence e ON e."submissionId"=s.id WHERE ${eligible} GROUP BY s."reportDate" ORDER BY s."reportDate"`,args.slice(0,2))).rows;
 const totals:Totals={submissions:0,analyzed:0,failed:0,noMatch:0,comparable:0,corrected:0,legacy:0,pending:0,skipped:0,unavailable:0};
 for(const day of days)for(const key of Object.keys(totals) as (keyof Totals)[])totals[key]+=Number(day[key]);
 // SQL groups unsuppressed daily counts into the requested interval before privacy is applied.
 const series=(await db.query(`SELECT GREATEST($1::date,CASE $3 WHEN 'daily' THEN s."reportDate" WHEN 'weekly' THEN date_trunc('week',s."reportDate"::timestamp)::date ELSE date_trunc('month',s."reportDate"::timestamp)::date END)::text AS date,COUNT(*)::int AS submissions,COUNT(*) FILTER(WHERE e.outcome='succeeded')::int AS analyzed FROM ai_submissions s LEFT JOIN ai_symptom_evidence e ON e."submissionId"=s.id WHERE ${eligible} GROUP BY 1 ORDER BY 1`,args)).rows as RawSymptomReport['series'];
 const buckets=new Map(series.map(r=>[r.date,r]));
 for(let t=Date.parse(range.from+'T00:00:00Z');t<=Date.parse(range.to+'T00:00:00Z');t+=86400000){const date=reportingBucket(new Date(t).toISOString().slice(0,10),range.interval,range.from);if(!buckets.has(date))buckets.set(date,{date,submissions:0,analyzed:0});}
 const facts=(await db.query(`SELECT f."conceptId" AS id,MAX(f.name) AS name,f.action,COUNT(*)::int AS count FROM ai_symptom_facts f JOIN ai_submissions s ON s.id=f."submissionId" WHERE ${eligible} GROUP BY f."conceptId",f.action ORDER BY count DESC,f."conceptId"`,args.slice(0,2))).rows;
 const versions=(await db.query(`SELECT DISTINCT e."modelVersions" FROM ai_symptom_evidence e JOIN ai_submissions s ON s.id=e."submissionId" WHERE ${eligible} AND e.outcome='succeeded' ORDER BY e."modelVersions" LIMIT 100`,args.slice(0,2))).rows.map(r=>r.modelVersions);
 return{totals,series:[...buckets.values()].sort((a,b)=>a.date.localeCompare(b.date)),facts,versions};
}
export async function symptomReport(pool:Pool,input:Record<string,unknown>){
 const today=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
 const range=symptomRange.parse({from:new Date(Date.parse(today+'T00:00:00Z')-29*86400000).toISOString().slice(0,10),to:today,...input});
 if(range.view==='corrections')throw new DomainError(410,'AI_CORRECTION_REPORT_RETIRED','Patient correction reporting has been retired.');
 const db=await pool.connect();try{await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await db.query("SET LOCAL statement_timeout='15s'");
  const raw=await aggregate(db,range);const disclosure=discloseSymptoms(raw);
  const {comparable,corrected,...totals}=disclosure.totals;void comparable;void corrected;
  const {correctionRate,additions,removals,changes,...recognition}=disclosure;void correctionRate;void additions;void removals;void changes;
  const data={contractVersion:2,view:range.view,range:{from:range.from,to:range.to},interval:range.interval,population:'Submitted bookings; original text detection, without patient review',recognitionSource:'nlp_present_only',reviewStatus:'not_patient_reviewed',availability:raw.totals.submissions===0?'empty':raw.totals.legacy===raw.totals.submissions?'legacy_only':'available',modelVersions:raw.versions,...recognition,totals};
  await db.query('COMMIT');return data;
 }catch(error){await db.query('ROLLBACK');throw error;}finally{db.release();}
}
export function symptomCsv(data:Awaited<ReturnType<typeof symptomReport>>){
 const cell=(value:unknown)=>{const text=value===null?'Hidden for Privacy':String(value);return '"'+(/^[\s]*[=+@-]/.test(text)?"'"+text:text).replaceAll('"','""')+'"';};
 const rows:unknown[][]=[['Text-Detected Symptoms Report'],['From',data.range.from,'To',data.range.to,'Interval',data.interval],['Population',data.population],['Recognition','Text-detected NLP present assertions only; manually selected main symptom excluded'],['Privacy','Submission counts are exact. Small symptom metrics and related values may be withheld.'],['Availability',data.availability],['Model versions',JSON.stringify(data.modelVersions)],['Clinical interpretation','Supplementary symptom recognition, not a diagnosis'],['Section','Metric','Count or rate']];
 for(const [name,value] of Object.entries(data.totals))rows.push(['Totals',name,value]);rows.push(['Recognition','Coverage',data.coverage],['Definition','Recognized symptom percentage','Count / successfully analyzed bookings, including zero matches']);
 rows.push(['Section','Symptom','Count','Percentage']);for(const r of data.recognized)rows.push(['Recognition',r.name,r.count,r.percentage]);
 rows.push(['Trend','Bucket start','Submissions','Analyzed']);for(const r of data.series)rows.push(['Trend',r.date,r.submissions,r.analyzed]);
 return rows.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
}
