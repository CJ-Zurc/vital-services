import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createMayaProvider,mayaCentavos} from '../src/eda/modules/payment/maya-provider.js';
const checkoutId=randomUUID(),operationId=randomUUID();
const input={operationId,appointmentId:randomUUID(),billingLineageId:randomUUID(),amountCentavos:49995,currency:'PHP' as const,successUrl:'https://vital.test/payment/return',cancelUrl:'https://vital.test/payment/return?cancel=1'};
const payment={id:checkoutId,requestReferenceNumber:operationId,status:'PAYMENT_SUCCESS',amount:'499.95',currency:'PHP',updatedAt:'2026-11-30T10:00:00Z'};
test('Maya creates checkout with public key and exact amount; reads use secret key',async()=>{
 const calls:{url:string;options:RequestInit}[]=[];const provider=createMayaProvider({publicKey:'pk-test',secretKey:'sk-test',fetcher:async(url,options)=>{calls.push({url:String(url),options:options!});return Response.json(options?.method==='POST'?{checkoutId,redirectUrl:'https://payments-web-sandbox.paymaya.com/checkout?id='+checkoutId}:payment);}});
 const checkout=await provider.createCheckout(input);assert.equal(checkout.status,'pending');assert.equal(checkout.paymentId,null);assert.ok(checkout.checkoutUrl);
 const body=JSON.parse(calls[0]!.options.body as string);assert.equal(body.totalAmount.value,499.95);assert.equal(body.requestReferenceNumber,operationId);assert.ok(!('buyer' in body));
 assert.equal(new Headers(calls[0]!.options.headers).get('Authorization'),'Basic '+Buffer.from('pk-test:').toString('base64'));
 assert.equal((await provider.retrieveCheckout(checkoutId)).status,'paid');assert.equal(new Headers(calls[1]!.options.headers).get('Authorization'),'Basic '+Buffer.from('sk-test:').toString('base64'));assert.equal(calls[0]!.url,'https://pg-sandbox.paymaya.com/checkout/v1/checkouts');
});
test('Maya reference recovery requires exactly one provider transaction',async()=>{
 for(const values of [[],[payment,payment]]){const provider=createMayaProvider({publicKey:'pk-test',secretKey:'sk-test',fetcher:async()=>Response.json(values)});await assert.rejects(provider.retrieveByReference!(operationId));}
});
test('Maya accepts checkout redirects only on the approved sandbox hosts', async () => {
  for (const host of ['payments-web-sandbox.paymaya.com', 'payments-web-sandbox.maya.ph']) {
    const redirectUrl = 'https://' + host + '/v2/checkout?id=' + checkoutId;
    const provider = createMayaProvider({ publicKey: 'pk-test', secretKey: 'sk-test',
      fetcher: async () => Response.json({ checkoutId, redirectUrl }) });
    assert.equal((await provider.createCheckout(input)).checkoutUrl, redirectUrl);
  }
  for (const redirectUrl of ['http://payments-web-sandbox.maya.ph/a', 'https://payments.maya.ph/a',
    'https://payments-web-sandbox.maya.ph.evil.test/a', 'https://payments-web-sandbox.maya.ph:443/a',
    'https://user@payments-web-sandbox.maya.ph/a', 'https://payments-web-sandbox.maya.ph/\\evil.test']) {
    const provider = createMayaProvider({ publicKey: 'pk-test', secretKey: 'sk-test',
      fetcher: async () => Response.json({ checkoutId, redirectUrl }) });
    await assert.rejects(provider.createCheckout(input), /MAYA_URL_INVALID/);
  }
});
test('Maya rejects malformed amounts, unrecognized statuses, invalid dates, unsafe URLs and failed transport',async()=>{
 assert.equal(mayaCentavos('499.95'),49995);assert.throws(()=>mayaCentavos(1.001));
 for(const raw of [{...payment,amount:1.001},{...payment,paymentStatus:'UNKNOWN'},{...payment,updatedAt:'bad'},{...payment,updatedAt:undefined,createdAt:'2026-11-30T09:00:00Z'},{...payment,isPaid:false},{...payment,paymentStatus:'PAYMENT_FAILED'},null]){const provider=createMayaProvider({publicKey:'pk-test',secretKey:'sk-test',fetcher:async()=>Response.json(raw)});await assert.rejects(provider.retrieveCheckout(checkoutId));}
 for(const redirectUrl of ['https://evil.test/a','https://payments-web-sandbox.paymaya.com.evil.test/a','https://payments-web-sandbox.paymaya.com:444/a']){const provider=createMayaProvider({publicKey:'pk-test',secretKey:'sk-test',fetcher:async()=>Response.json({checkoutId,redirectUrl})});await assert.rejects(provider.createCheckout(input));}
 const provider=createMayaProvider({publicKey:'pk-test',secretKey:'sk-test',fetcher:async()=>{throw new Error('private');}});await assert.rejects(provider.createCheckout(input),/MAYA_RESPONSE_OR_TRANSPORT_ERROR/);
});
test('Maya does not treat authorization as payment or enable automatic refunds',async()=>{
 const provider=createMayaProvider({publicKey:'pk-test',secretKey:'sk-test',fetcher:async()=>Response.json({...payment,status:'AUTHORIZED'})});assert.equal((await provider.retrieveCheckout(checkoutId)).status,'pending');await assert.rejects(provider.createRefund({operationId,paymentId:checkoutId,amountCentavos:49995,currency:'PHP',reason:'others'}),/MAYA_REFUND_DEFERRED/);
});


test('Maya runtime starts from mounted files without PayMongo credentials and rejects live mode',async()=>{
 const {mkdtempSync,writeFileSync,unlinkSync,rmdirSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');const {paymentRuntime}=await import('../src/eda/modules/payment/payment-runtime.js');
 const dir=mkdtempSync(join(tmpdir(),'vital-maya-test-')),pub=join(dir,'public'),secret=join(dir,'secret');writeFileSync(pub,'pk-unit-test');writeFileSync(secret,'sk-unit-test');
 try{const environment={VITAL_EDA_ENABLED:'true',VITAL_EDA_PAYMENT_ENABLED:'true',VITAL_PAYMENT_PROVIDER:'maya',VITAL_MAYA_ENVIRONMENT:'sandbox',VITAL_MAYA_PUBLIC_KEY_FILE:pub,VITAL_MAYA_SECRET_KEY_FILE:secret,VITAL_PAYMENT_APP_ORIGIN:'https://vital.test'};assert.ok(paymentRuntime({corePool:{} as never,integrationsPool:{} as never},environment));assert.throws(()=>paymentRuntime({corePool:{} as never,integrationsPool:{} as never},{...environment,VITAL_MAYA_ENVIRONMENT:'production'}),/MAYA_SANDBOX_REQUIRED/);}finally{unlinkSync(pub);unlinkSync(secret);rmdirSync(dir);}
});
