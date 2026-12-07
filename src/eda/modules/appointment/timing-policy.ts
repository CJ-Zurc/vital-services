export const timeRules=['REQUEST_CUTOFF','JOIN_WINDOW','CODE_WINDOW','COMPLETION_START','NO_SHOW_TIME','PAPERWORK_DEADLINE','ABSENCE_WAIT','AUTO_EXPIRY','AUTO_COMPLETION'] as const;
export type TimeRule=typeof timeRules[number];
export const normalMinutes={REQUEST_GRACE:0,JOIN_LEAD:15,CODE_LEAD:30,CODE_GRACE:120,COMPLETION_WINDOW:2880,NO_SHOW_GRACE:0,ABSENCE_WAIT:15} as const;
export function appointmentTiming(environment:NodeJS.ProcessEnv=process.env){
 const bool=(key:string,fallback:boolean)=>{const v=environment[key];if(v===undefined||v==='')return fallback;if(v!=='true'&&v!=='false')throw Error('APPOINTMENT_TIMING_CONFIG_INVALID:'+key);return v==='true';};
 const demo=bool('VITAL_APPOINTMENT_DEMO_ENABLED',false),stage=(environment.APP_ENV??environment.NODE_ENV??'unknown').toLowerCase();
 if(demo&&!['development','testing','test','staging'].includes(stage))throw Error('APPOINTMENT_DEMO_FORBIDDEN');
 const enabled=Object.fromEntries(timeRules.map(rule=>[rule,!demo||bool('VITAL_DEMO_'+rule+'_ENABLED',true)])) as Record<TimeRule,boolean>;
 const minutes={...normalMinutes} as Record<keyof typeof normalMinutes,number>;
 for(const key of Object.keys(minutes) as (keyof typeof normalMinutes)[]){const raw=environment['VITAL_DEMO_'+key+'_MINUTES'];if(raw!==undefined&&(!/^\d+$/.test(raw)||Number(raw)>525600||key==='COMPLETION_WINDOW'&&Number(raw)<1))throw Error('APPOINTMENT_TIMING_CONFIG_INVALID:'+key);if(demo&&raw!==undefined)minutes[key]=Number(raw);}
 return {demo,enabled,minutes};
}
export function paperworkExpired(deadline:Date,now:number,environment:NodeJS.ProcessEnv=process.env){return appointmentTiming(environment).enabled.PAPERWORK_DEADLINE&&deadline.getTime()<=now;}
export function completionTooEarly(start:Date,now:number){return appointmentTiming().enabled.COMPLETION_START&&start.getTime()>now;}

export function clinicalCutoff(deadline:Date,effectiveAt:Date){return appointmentTiming().enabled.PAPERWORK_DEADLINE?new Date(Math.min(deadline.getTime(),effectiveAt.getTime())):effectiveAt;}
