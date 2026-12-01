import { createHash, timingSafeEqual } from 'node:crypto';
import type { Pool } from 'pg';
import { z } from 'zod';
import { DomainError, type Actor } from '../../contracts/actor.js';

const text = z.string().min(1).max(255);
const notification = z.object({
  event: z.enum(['payment_session.completed', 'payment_session.expired', 'payment.capture',
    'payment.failure', 'payment.authorization']),
  business_id: text,
  created: z.string().datetime().optional(),
  data: z.object({ reference_id: text.optional(), payment_session_id: text.nullish(),
    payment_id: text.nullish(), payment_request_id: text.nullish(), latest_payment_request_id: text.nullish(),
    captures: z.array(z.object({capture_id:text}).strip()).max(50).optional() }).strip(),
}).strip();
function denied(status: number, code: string): never { throw new DomainError(status, code, 'Payment notification rejected.'); }

export function createXenditWebhook(pool: Pool, token: string, businessId: string) {
  if (!token || !businessId) throw new Error('XENDIT_WEBHOOK_CONFIGURATION_REQUIRED');
  return {
    async receive(actor: Actor, raw: unknown) {
      if (actor.role !== 'service' || actor.serviceId !== 'vital-web' || actor.resource !== 'payments:xendit-webhook'
        || actor.isSuperAdmin || actor.scopes.length !== 1 || actor.scopes[0] !== 'payments.webhook.receive') {
        denied(403, 'PAYMENT_WEBHOOK_ACTOR_DENIED');
      }
      const body = z.object({ token: z.string().max(512), notification: z.unknown() }).strict().parse(raw);
      if (!timingSafeEqual(createHash('sha256').update(body.token).digest(), createHash('sha256').update(token).digest())) {
        denied(401, 'XENDIT_WEBHOOK_TOKEN_INVALID');
      }
      const n = notification.parse(body.notification);
      if (n.business_id !== businessId) denied(403, 'XENDIT_MERCHANT_MISMATCH');
      const paymentRequestId = n.data.payment_request_id ?? n.data.latest_payment_request_id ?? null;
      const isSessionEvent = n.event === 'payment_session.completed' || n.event === 'payment_session.expired';
      if (!n.data.payment_session_id && (isSessionEvent || !n.data.payment_id && !paymentRequestId)) {
        denied(400, 'XENDIT_NOTIFICATION_INVALID');
      }
      const normalized = { event: n.event, sessionId: n.data.payment_session_id ?? null,
        paymentId: n.data.payment_id ?? null, paymentRequestId,
        reference: n.data.reference_id ?? null, created: n.created ?? null,
        captureIds: n.data.captures?.map(c=>c.capture_id).sort() ?? [] };
      // Xendit timestamps each Session delivery attempt. A retry is the same event.
      const identity = isSessionEvent
        ? { businessId, event: n.event, sessionId: normalized.sessionId } : normalized;
      const key = createHash('sha256').update(JSON.stringify(identity)).digest('hex');
      // Store only reconciliation identifiers. Credentials and patient payloads are discarded.
      await pool.query(`INSERT INTO xendit_webhook_notifications
        (id,event,"sessionId","paymentId","paymentRequestId",reference) VALUES($1,$2,$3,$4,$5,$6)
        ON CONFLICT(id) DO NOTHING`, [key, normalized.event, normalized.sessionId, normalized.paymentId, normalized.paymentRequestId, normalized.reference]);
      return { received: true };
    },
    async lookupSession(reference: string) {
      const rows = await pool.query(`SELECT DISTINCT "sessionId" FROM xendit_webhook_notifications
        WHERE reference=$1 AND "sessionId" IS NOT NULL LIMIT 2`, [reference]);
      if (rows.rows.length !== 1) return null;
      return rows.rows[0].sessionId as string;
    },
    async drain(reconcileAttempt: (operationId: string) => Promise<void>) {
      // Claim short leases; provider calls run outside database locks.
      const rows = await pool.query(`UPDATE xendit_webhook_notifications SET "leaseUntil"=NOW()+INTERVAL '90 seconds'
        WHERE id IN (SELECT id FROM xendit_webhook_notifications WHERE "processedAt" IS NULL
        AND "nextAttemptAt"<=NOW() AND ("leaseUntil" IS NULL OR "leaseUntil"<NOW()) AND attempts<10
        ORDER BY "receivedAt",id LIMIT 20 FOR UPDATE SKIP LOCKED) RETURNING *`);
      for (const n of rows.rows) {
        try {
          const matches = await pool.query(`SELECT DISTINCT o.id FROM payment_operations o JOIN payments p ON p.id=o."paymentId"
            WHERE p."paymentProvider"='xendit' AND p."providerMode"='sandbox' AND o."operationType"='checkout'
            AND (o.id=$1 OR o."providerId"=$2 OR (p."currentCheckoutOperationId"=o.id AND
              (p."checkoutSessionId"=$2 OR p."providerPaymentId"=$3 OR p."xenditPaymentRequestId"=$4))) LIMIT 2`,
            [n.reference, n.sessionId, n.paymentId, n.paymentRequestId]);
          if (matches.rows.length !== 1) throw new Error('XENDIT_NOTIFICATION_UNMATCHED');
          await reconcileAttempt(matches.rows[0].id);
          await pool.query('UPDATE xendit_webhook_notifications SET "processedAt"=NOW(),"leaseUntil"=NULL WHERE id=$1', [n.id]);
        } catch {
          await pool.query(`UPDATE xendit_webhook_notifications SET attempts=attempts+1,"leaseUntil"=NULL,
            "nextAttemptAt"=NOW()+INTERVAL '1 minute' * LEAST(60,POWER(2,attempts)) WHERE id=$1`, [n.id]);
        }
      }
      return rows.rows.length;
    },
  };
}
