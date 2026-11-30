import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createMayaWebhook} from '../src/eda/modules/payment/maya-webhook.js';
const actor={authId:randomUUID(),role:'service',serviceId:'vital-web',isSuperAdmin:false,resource:'payments:maya-webhook',scopes:['payments.webhook.receive'],correlationId:randomUUID()} as const;
test('Maya webhook stores only bounded identifiers, normalizes aliases and is idempotent',async()=>{
 const entries=new Map<string,unknown>();const api=createMayaWebhook({query:async(sql:string,args:unknown[])=>{assert.match(sql,/ON CONFLICT/);entries.set(String(args[0]),args);return{rows:[]};}} as never);
 const id=randomUUID(),requestReferenceNumber=randomUUID();await api.receive(actor as never,{id,requestReferenceNumber,status:'PAYMENT_SUCCESS',buyer:{name:'never store'}});await api.receive(actor as never,{id,requestReferenceNumber,paymentStatus:'PAYMENT_SUCCESS',status:'COMPLETED'});assert.equal(entries.size,1);assert.equal(JSON.stringify([...entries.values()]).includes('buyer'),false);
 await assert.rejects(api.receive({...actor,role:'patient'} as never,{id,status:'PAYMENT_SUCCESS'}));await assert.rejects(api.receive(actor as never,{id,status:'UNKNOWN'}));
 const failed=createMayaWebhook({query:async()=>{throw new Error('unavailable');}} as never);await assert.rejects(failed.receive(actor as never,{id,status:'PAYMENT_FAILED'}));
});
test('Maya worker retains racing notifications and schedules only matching stored payments',async()=>{
 let matched=false;const calls:string[]=[];const tx={query:async(sql:string)=>{calls.push(sql);if(sql.startsWith('SELECT * FROM maya'))return{rows:[{id:'event',paymentId:randomUUID(),referenceNumber:randomUUID()}]};if(sql.startsWith('SELECT id,'))return{rows:matched?[{id:randomUUID(),billingLineageId:randomUUID()}]:[]};return{rows:[]};},release(){}};
 const api=createMayaWebhook({connect:async()=>tx} as never);await api.drain();assert.ok(calls.some(s=>s.includes('attempts=attempts+1')));assert.equal(calls.some(s=>s.startsWith('UPDATE payments')),false);
 calls.length=0;matched=true;await api.drain();assert.ok(calls.some(s=>s.includes('SKIP LOCKED')));assert.ok(calls.some(s=>s.startsWith('UPDATE payments')));assert.ok(!calls.some(s=>s.includes("status='paid'")));
});
