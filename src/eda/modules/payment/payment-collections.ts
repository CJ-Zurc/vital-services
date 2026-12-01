import type {Pool} from "pg";
import type {Actor} from "../../contracts/actor.js";
import {DomainError} from "../../contracts/actor.js";
import {completionRole,completionUnavailable} from "../../contracts/completion.js";
import {reportRange,reportBounds,reportBucketSql,type ReportRange,type CollectionsReport} from "../../contracts/admin-reporting.js";
import {reportingBucket} from "../intelligence/reporting-buckets.js";
import type {CompletionPaymentAuthority} from "./payment-completion.js";
export function safeCentavos(value:unknown){const n=BigInt(String(value));if(n<0n||n>BigInt(Number.MAX_SAFE_INTEGER))throw new DomainError(503,"REPORT_AMOUNT_INVALID","Financial aggregate is unavailable.");return Number(n);}
export function createCollectionsRead(pool:Pool,authority?:CompletionPaymentAuthority){
 return async(actor:Actor,raw:ReportRange):Promise<CollectionsReport>=>{
  completionRole(actor,"admin","completion.admin.collections");if(!authority)completionUnavailable("PAYMENT_AUTHORITY");await authority.admin(actor);
  const range=reportRange(raw),bounds=reportBounds(range);
  // Aggregate immutable provider payment IDs and refund IDs rather than webhook rows.
  const sql=`WITH collected AS (
    SELECT DISTINCT ON ("paymentProvider",COALESCE("providerPaymentId","paymongoPaymentId")) "paymentProvider",COALESCE("providerPaymentId","paymongoPaymentId") AS "providerPaymentId","amountCentavos","paidAt"
    FROM payments WHERE "paymentProvider" IN ('paymongo','maya','xendit') AND "providerMode"='sandbox' AND currency='PHP'
     AND COALESCE("providerPaymentId","paymongoPaymentId") IS NOT NULL AND "paidAt" IS NOT NULL AND "verifiedAt" IS NOT NULL AND NOT "reviewRequired"
    ORDER BY "paymentProvider",COALESCE("providerPaymentId","paymongoPaymentId"),id
   ), refunded AS (
    SELECT DISTINCT ON ("paymentProvider","refundId") "paymentProvider","refundId","amountCentavos","refundedAt"
    FROM payments WHERE "paymentProvider" IN ('paymongo','maya','xendit') AND "providerMode"='sandbox' AND currency='PHP'
     AND "refundId" IS NOT NULL AND status='refunded' AND "refundedAt" IS NOT NULL AND NOT "reviewRequired"
     AND "refundReason" IS DISTINCT FROM 'TRACE external refund confirmed'
    ORDER BY "paymentProvider","refundId",id
   ), events AS (
    SELECT ("paidAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Manila')::date AS date,"paymentProvider"::text AS provider,"amountCentavos"::numeric AS collected,0::numeric AS refunded FROM collected WHERE "paidAt">=$1 AND "paidAt"<$2
    UNION ALL
    SELECT ("refundedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Manila')::date,"paymentProvider"::text,0::numeric,"amountCentavos"::numeric FROM refunded WHERE "refundedAt">=$1 AND "refundedAt"<$2
   ) SELECT GREATEST(${reportBucketSql("date",range.interval)},$3::date)::text AS date,provider,SUM(collected)::text AS collected,SUM(refunded)::text AS refunded FROM events GROUP BY 1,2 ORDER BY 1,2`;
  const rows=(await pool.query(sql,[...bounds,range.from])).rows;await authority.admin(actor);
  const buckets=new Map<string,{date:string;collectedCentavos:number;refundedCentavos:number;netCentavos:number}>();
  for(let d=Date.parse(range.from+"T00:00:00Z");d<=Date.parse(range.to+"T00:00:00Z");d+=86400000){const date=reportingBucket(new Date(d).toISOString().slice(0,10),range.interval,range.from);buckets.set(date,{date,collectedCentavos:0,refundedCentavos:0,netCentavos:0});}
  const providers=new Map<string,{provider:string;collectedCentavos:number;refundedCentavos:number}>();
  for(const row of rows){const collectedCentavos=safeCentavos(row.collected),refundedCentavos=safeCentavos(row.refunded);const previous=buckets.get(row.date)!;buckets.set(row.date,{date:row.date,collectedCentavos:previous.collectedCentavos+collectedCentavos,refundedCentavos:previous.refundedCentavos+refundedCentavos,netCentavos:previous.netCentavos+collectedCentavos-refundedCentavos});const name=row.provider??'paymongo',totals=providers.get(name)??{provider:name,collectedCentavos:0,refundedCentavos:0};totals.collectedCentavos+=collectedCentavos;totals.refundedCentavos+=refundedCentavos;providers.set(name,totals);}
  const series=[...buckets.values()],collectedCentavos=safeCentavos(series.reduce((n,r)=>n+BigInt(r.collectedCentavos),0n)),refundedCentavos=safeCentavos(series.reduce((n,r)=>n+BigInt(r.refundedCentavos),0n));
  return{providers:[...providers.values()],range,currency:"PHP",providerMode:"sandbox",series,totals:{collectedCentavos,refundedCentavos,netCentavos:collectedCentavos-refundedCentavos}};
 };
}
