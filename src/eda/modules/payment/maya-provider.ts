import {createHash} from 'node:crypto';
import {z} from 'zod';
import {boundedJsonReceipt} from '../../infrastructure/http-receipt.js';
import {ProviderError,type PaymentProvider,type CheckoutObservation} from './payment-provider.js';
const base='https://pg-sandbox.paymaya.com';
const checkoutHosts = ['payments-web-sandbox.paymaya.com', 'payments-web-sandbox.maya.ph'];
const id=z.uuid();
const reference=z.string().min(1).max(36);
const amount=z.union([z.string().regex(/^\d+(?:\.\d{1,2})?$/),z.number().finite().nonnegative()]);
export function mayaCentavos(value:unknown){
 const parsed=amount.parse(value),text=String(parsed);if(!/^\d+(?:\.\d{1,2})?$/.test(text))throw new ProviderError('MAYA_AMOUNT_INVALID',false);
 const [whole,fraction='']=text.split('.');const cents=BigInt(whole!)*100n+BigInt(fraction.padEnd(2,'0'));if(cents<1n||cents>2147483647n)throw new ProviderError('MAYA_AMOUNT_INVALID',false);return Number(cents);
}
export function mayaCheckoutUrl(value: unknown) {
  const text = z.string().max(2048).parse(value);
  if (/[\s\\\u0000-\u001f\u007f]/.test(text) || !checkoutHosts.some(host => text.startsWith('https://' + host + '/'))) {
    throw new ProviderError('MAYA_URL_INVALID', false);
  }
  const url = new URL(text);
  if (!checkoutHosts.includes(url.hostname) || url.username || url.password || url.port) {
    throw new ProviderError('MAYA_URL_INVALID', false);
  }
  return text;
}
export function createMayaProvider(options:{publicKey:string;secretKey:string;fetcher?:typeof fetch}):PaymentProvider{
 if(!options.publicKey.startsWith('pk-')||!options.secretKey.startsWith('sk-'))throw new Error('MAYA_KEYS_REQUIRED');
 const fetcher=options.fetcher??fetch;
 async function request(method:string,path:string,key:string,body?:unknown){
  try{const response=await fetcher(base+path,{method,redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Basic '+Buffer.from(key+':').toString('base64'),Accept:'application/json','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
   const data=await boundedJsonReceipt(response,65536);if(!response.ok)throw new ProviderError('MAYA_HTTP_'+response.status,[400,401,403,422].includes(response.status));return data;
  }catch(error){if(error instanceof ProviderError)throw error;throw new ProviderError('MAYA_RESPONSE_OR_TRANSPORT_ERROR',false);}
 }
 function observe(raw:unknown):CheckoutObservation{
  const p=z.object({id,requestReferenceNumber:reference,paymentStatus:z.string().optional(),status:z.string().optional(),isPaid:z.boolean().optional(),amount:amount.optional(),currency:z.literal('PHP').optional(),totalAmount:z.object({value:amount,currency:z.literal('PHP')}).optional(),paymentDetails:z.object({paymentAt:z.string().nullish()}).optional(),createdAt:z.string().optional(),updatedAt:z.string().optional(),receipt:z.object({transactionDate:z.string().optional()}).optional()}).passthrough().parse(raw);
  const state=p.paymentStatus??p.status;if(!state||(!p.amount&&!p.totalAmount)||(!p.currency&&!p.totalAmount?.currency))throw new ProviderError('MAYA_PAYMENT_INVALID',false);
  const states=['PENDING_TOKEN','PENDING_PAYMENT','FOR_AUTHENTICATION','AUTHENTICATING','AUTH_SUCCESS','PAYMENT_PROCESSING','AUTHORIZED','DONE','PAYMENT_SUCCESS','CAPTURED','PAYMENT_FAILED','AUTH_FAILED','PAYMENT_EXPIRED','PAYMENT_CANCELLED','VOIDED','REFUNDED','CAPTURE_HOLD_EXPIRED'];
  if(p.paymentStatus&&p.status&&states.includes(p.status)&&p.status!==p.paymentStatus)throw new ProviderError('MAYA_STATUS_INVALID',false);
  if(!states.includes(state))throw new ProviderError('MAYA_STATUS_UNKNOWN',false);
  const paid=state==='PAYMENT_SUCCESS',closed=['PAYMENT_FAILED','AUTH_FAILED','PAYMENT_EXPIRED','PAYMENT_CANCELLED','VOIDED','REFUNDED','CAPTURE_HOLD_EXPIRED'].includes(state);
  if(paid&&p.isPaid===false)throw new ProviderError('MAYA_PAID_STATE_INVALID',false);
  const stamp=p.paymentDetails?.paymentAt??p.receipt?.transactionDate??p.updatedAt;
  if(paid&&(!stamp||!Number.isFinite(Date.parse(stamp))))throw new ProviderError('MAYA_PAID_DATE_INVALID',false);
  return{checkoutSessionId:p.id,checkoutUrl:null,paymentIntentId:null,paymentId:paid?p.id:null,status:paid?'paid':closed?'failed':'pending',checkoutState:closed?'expired':'active',amountCentavos:mayaCentavos(p.amount??p.totalAmount!.value),currency:'PHP',paidAt:paid?new Date(stamp!).toISOString():null,livemode:false,appointmentId:null,billingLineageId:null,referenceNumber:p.requestReferenceNumber,reversed:['VOIDED','REFUNDED'].includes(state)};
 }
 const retrieve=async(value:string)=>observe(await request('GET','/payments/v1/payments/'+id.parse(value),options.secretKey));
 return{kind:'maya',checkoutContext:createHash('sha256').update('maya-checkout-v1:'+base+':'+options.publicKey+':'+options.secretKey).digest('hex'),
  async createCheckout(input){id.parse(input.operationId);const cents=z.number().int().positive().max(2147483647).parse(input.amountCentavos);
   const total={value:Number((cents/100).toFixed(2)),currency:'PHP'};
   const raw=await request('POST','/checkout/v1/checkouts',options.publicKey,{totalAmount:total,items:[{name:'Consultation Fee',quantity:1,amount:total,totalAmount:total}],requestReferenceNumber:input.operationId,redirectUrl:{success:input.successUrl,failure:input.cancelUrl,cancel:input.cancelUrl}});
   const response=z.object({checkoutId:id,redirectUrl:z.string()}).parse(raw);
   return{checkoutSessionId:response.checkoutId,checkoutUrl:mayaCheckoutUrl(response.redirectUrl),paymentIntentId:null,paymentId:null,status:'pending',checkoutState:'active',amountCentavos:cents,currency:'PHP',paidAt:null,livemode:false,appointmentId:input.appointmentId,billingLineageId:input.billingLineageId,referenceNumber:input.operationId};
  },retrieveCheckout:retrieve,
  async retrieveByReference(rrn){const rows=z.array(z.unknown()).max(100).parse(await request('GET','/payments/v1/payment-rrns/'+encodeURIComponent(reference.parse(rrn)),options.secretKey));if(rows.length!==1)throw new ProviderError('MAYA_REFERENCE_AMBIGUOUS',false);return observe(rows[0]);},
  async expireCheckout(value){await request('POST','/payments/v1/payments/'+id.parse(value)+'/cancel',options.secretKey);return retrieve(value);},
  async createRefund(){throw new ProviderError('MAYA_REFUND_DEFERRED',true);},async retrieveRefund(){throw new ProviderError('MAYA_REFUND_DEFERRED',true);}
 };
}
