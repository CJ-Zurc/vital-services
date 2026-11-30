import {createHash} from 'node:crypto';
import type {Pool} from 'pg';
import {z} from 'zod';
import {DomainError,type Actor} from '../../contracts/actor.js';
const notification=z.object({id:z.uuid(),requestReferenceNumber:z.string().min(1).max(36).optional(),paymentStatus:z.enum(['PAYMENT_SUCCESS','PAYMENT_FAILED','PAYMENT_EXPIRED','PAYMENT_CANCELLED']).optional(),status:z.string().max(64).optional()}).strip().refine(n=>['PAYMENT_SUCCESS','PAYMENT_FAILED','PAYMENT_EXPIRED','PAYMENT_CANCELLED'].includes(n.paymentStatus??n.status??'')&&(!n.paymentStatus||!n.status||!['PAYMENT_SUCCESS','PAYMENT_FAILED','PAYMENT_EXPIRED','PAYMENT_CANCELLED'].includes(n.status)||n.paymentStatus===n.status));
export function createMayaWebhook(pool:Pool){
 return{
  async receive(actor:Actor,body:unknown){
   if(actor.role!=='service'||actor.serviceId!=='vital-web'||actor.resource!=='payments:maya-webhook'||actor.scopes.length!==1||actor.scopes[0]!=='payments.webhook.receive'||actor.isSuperAdmin)throw new DomainError(403,'PAYMENT_WEBHOOK_ACTOR_DENIED','Denied.');
   const n=notification.parse(body);const key=createHash('sha256').update(JSON.stringify({id:n.id,referenceNumber:n.requestReferenceNumber??null,status:n.paymentStatus??n.status})).digest('hex');
   await pool.query('INSERT INTO maya_webhook_notifications(id,"paymentId","referenceNumber") VALUES($1,$2,$3) ON CONFLICT(id) DO NOTHING',[key,n.id,n.requestReferenceNumber??null]);return{received:true};
  },
  async drain(){
   // SKIP LOCKED and the payment lineage lock serialize concurrent API/worker deliveries.
   const tx=await pool.connect();try{await tx.query('BEGIN');
    const rows=(await tx.query('SELECT * FROM maya_webhook_notifications WHERE "processedAt" IS NULL AND "nextAttemptAt"<=NOW() AND attempts<10 ORDER BY "receivedAt",id LIMIT 20 FOR UPDATE SKIP LOCKED')).rows;
    for(const n of rows){
     const row=(await tx.query(`SELECT id,"billingLineageId" FROM payments WHERE "paymentProvider"='maya' AND "providerMode"='sandbox' AND ("checkoutSessionId"=$1 OR ($2::text IS NOT NULL AND "currentCheckoutOperationId"=$2)) LIMIT 1`,[n.paymentId,n.referenceNumber])).rows[0];
     if(row){await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['payment:'+row.billingLineageId]);await tx.query('UPDATE payments SET "nextReconcileAt"=NOW() WHERE id=$1',[row.id]);await tx.query('UPDATE maya_webhook_notifications SET "processedAt"=NOW() WHERE id=$1',[n.id]);}
     else await tx.query(`UPDATE maya_webhook_notifications SET attempts=attempts+1,"nextAttemptAt"=NOW()+INTERVAL '1 minute' WHERE id=$1`,[n.id]);
    }await tx.query('COMMIT');return rows.length;
   }catch(error){await tx.query('ROLLBACK');throw error;}finally{tx.release();}
  }
 };
}
