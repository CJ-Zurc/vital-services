import { createHash } from 'node:crypto';
import { z } from 'zod';
import { boundedJsonReceipt } from '../../infrastructure/http-receipt.js';
import { ProviderError, type CheckoutObservation } from './payment-provider.js';

const base = 'https://api.xendit.co';
const sessionId = z.string().regex(/^ps-[a-f0-9]{24}$/);
const paymentId = z.string().regex(/^py-[a-f0-9-]{36}$/);
const reference = z.string().uuid();
const session = z.object({
  payment_session_id: sessionId, reference_id: reference, business_id: z.string().min(1),
  session_type: z.literal('PAY'), currency: z.literal('PHP'), country: z.literal('PH'),
  amount: z.union([z.string(), z.number()]),
  status: z.enum(['ACTIVE', 'COMPLETED', 'EXPIRED', 'CANCELED']),
  payment_link_url: z.string().nullable().optional(), payment_id: paymentId.nullable().optional(),
  payment_request_id: z.string().nullable().optional(),
  latest_payment_request_id: z.string().nullable().optional(),
  metadata: z.object({ appointmentId: z.string().uuid(), billingLineageId: z.string().uuid() }),
});

export function xenditCentavos(value: unknown): number {
  const text = String(value);
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) throw new ProviderError('XENDIT_AMOUNT_INVALID', false);
  const [whole, fraction = ''] = text.split('.');
  const cents = BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, '0'));
  if (cents < 1n || cents > 2147483647n) throw new ProviderError('XENDIT_AMOUNT_INVALID', false);
  return Number(cents);
}

export function xenditCheckoutUrl(value: unknown): string {
  const text = z.string().max(2048).parse(value);
  const url = new URL(text);
  if (!/^https:\/\/(?:checkout-staging\.xendit\.co|dev\.xen\.to)\//.test(text)
    || /[\s\\\u0000-\u001f]/.test(text) || url.username || url.password || url.port
    || !['checkout-staging.xendit.co', 'dev.xen.to'].includes(url.hostname)) {
    throw new ProviderError('XENDIT_URL_INVALID', false);
  }
  return text;
}

type CheckoutInput = {
  operationId: string; appointmentId: string; billingLineageId: string; amountCentavos: number;
  currency: 'PHP'; successUrl: string; cancelUrl: string;
};

/** Pure request builder: persist this exact payload before sending it to the provider. */
export function xenditCheckoutRequest(input: CheckoutInput) {
  reference.parse(input.operationId);
  z.string().uuid().parse(input.appointmentId);
  z.string().uuid().parse(input.billingLineageId);
  if (input.currency !== 'PHP' || !Number.isSafeInteger(input.amountCentavos) || input.amountCentavos <= 0) {
    throw new ProviderError('XENDIT_AMOUNT_INVALID', true);
  }
  const amount = Number(`${Math.floor(input.amountCentavos / 100)}.${String(input.amountCentavos % 100).padStart(2, '0')}`);
  if (xenditCentavos(amount) !== input.amountCentavos) throw new ProviderError('XENDIT_AMOUNT_INVALID', true);
  return {
    reference_id: input.operationId, session_type: 'PAY', mode: 'PAYMENT_LINK', capture_method: 'AUTOMATIC',
    allow_save_payment_method: 'DISABLED', currency: 'PHP', country: 'PH', amount,
    allowed_payment_channels: ['CARDS', 'GCASH'], description: 'Consultation Fee',
    success_return_url: input.successUrl, cancel_return_url: input.cancelUrl,
    metadata: { appointmentId: input.appointmentId, billingLineageId: input.billingLineageId },
  };
}

export function createXenditProvider(options: {
  secretKey: string; businessId: string; environment: string; fetcher?: typeof fetch;
  lookupSession?: (reference: string) => Promise<string | null>;
}) {
  if (options.environment !== 'test' || !options.secretKey.startsWith('xnd_development_')) {
    throw new Error('XENDIT_TEST_CREDENTIALS_REQUIRED');
  }
  if (!options.businessId.trim()) throw new Error('XENDIT_BUSINESS_ID_REQUIRED');
  async function request(method: string, path: string, body?: unknown): Promise<unknown> {
    try {
      const response = await (options.fetcher ?? fetch)(base + path, {
        method, redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: { Authorization: 'Basic ' + Buffer.from(options.secretKey + ':').toString('base64'),
          'Content-Type': 'application/json', ...(path.startsWith('/v3/') ? { 'api-version': '2024-11-11' } : {}) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      if (!response.ok) throw new ProviderError('XENDIT_HTTP_' + response.status, [400, 401, 403, 422].includes(response.status));
      return await boundedJsonReceipt(response, 65536);
    } catch (error) {
      if (error instanceof ProviderError) throw error;
      throw new ProviderError('XENDIT_RESPONSE_OR_TRANSPORT_ERROR', false);
    }
  }
  async function observe(raw: unknown): Promise<CheckoutObservation> {
    const s = session.parse(raw);
    const requestId = s.payment_request_id ?? s.latest_payment_request_id ?? null;
    if (s.business_id !== options.businessId) throw new ProviderError('XENDIT_MERCHANT_MISMATCH', false);
    let paidAt: string | null = null;
    let captureIds: string[] = [];
    if (s.status === 'COMPLETED') {
      const p = z.object({ payment_id: paymentId, business_id: z.string(), payment_request_id: z.string(),
        currency: z.literal('PHP'), country: z.literal('PH'), status: z.literal('SUCCEEDED'),
        request_amount: z.union([z.string(), z.number()]),
        captures: z.array(z.object({ capture_id: z.string().min(1), capture_timestamp: z.string().datetime(),
          capture_amount: z.union([z.string(), z.number()]) })).min(1),
      }).parse(await request('GET', '/v3/payments/' + paymentId.parse(s.payment_id)));
      if (p.business_id !== options.businessId || p.payment_id !== s.payment_id
        || !requestId || p.payment_request_id !== requestId
        || xenditCentavos(p.request_amount) !== xenditCentavos(s.amount)
        || p.captures.reduce((sum, c) => sum + xenditCentavos(c.capture_amount), 0) !== xenditCentavos(s.amount)
        || new Set(p.captures.map(c => c.capture_id)).size !== p.captures.length) {
        throw new ProviderError('XENDIT_PAYMENT_BINDING_INVALID', false);
      }
      paidAt = new Date(Math.max(...p.captures.map(c => Date.parse(c.capture_timestamp)))).toISOString();
      captureIds = p.captures.map(c => c.capture_id);
    }
    return { checkoutSessionId: s.payment_session_id,
      checkoutUrl: s.status === 'ACTIVE' && s.payment_link_url ? xenditCheckoutUrl(s.payment_link_url) : null,
      paymentIntentId: null, paymentRequestId: requestId, captureIds, paymentId: paidAt ? s.payment_id! : null,
      status: paidAt ? 'paid' : ['EXPIRED', 'CANCELED'].includes(s.status) ? 'failed' : 'pending',
      checkoutState: ['EXPIRED', 'CANCELED'].includes(s.status) ? 'expired' : 'active',
      amountCentavos: xenditCentavos(s.amount), currency: 'PHP', paidAt, livemode: false,
      appointmentId: s.metadata.appointmentId, billingLineageId: s.metadata.billingLineageId,
      referenceNumber: s.reference_id };
  }
  async function retrieveCheckout(id: string) { return observe(await request('GET', '/sessions/' + sessionId.parse(id))); }
  return {
    kind: 'xendit' as const,
    canonicalCheckoutRequest: xenditCheckoutRequest,
    checkoutContext: createHash('sha256').update(base + ':' + options.businessId + ':' + options.secretKey).digest('hex'),
    async createCheckout(input: CheckoutInput) {
      const raw = await request('POST', '/sessions', xenditCheckoutRequest(input));
      // Creation already succeeded. A later decode/verification failure cannot prove no session exists.
      try { return await observe(raw); }
      catch { throw new ProviderError('XENDIT_CREATED_SESSION_UNVERIFIED', false); }
    },
    retrieveCheckout,
    async retrieveByReference(value: string) {
      const id = await options.lookupSession?.(reference.parse(value));
      if (!id) throw new ProviderError('XENDIT_CREATION_UNRESOLVED', false);
      const observation = await retrieveCheckout(id);
      if (observation.referenceNumber !== value) throw new ProviderError('XENDIT_REFERENCE_MISMATCH', false);
      return observation;
    },
    async expireCheckout(id: string) { await request('POST', '/sessions/' + sessionId.parse(id) + '/cancel'); return retrieveCheckout(id); },
    async createRefund(): Promise<never> { throw new ProviderError('XENDIT_REFUND_OUT_OF_SCOPE', true); },
    async retrieveRefund(): Promise<never> { throw new ProviderError('XENDIT_REFUND_OUT_OF_SCOPE', true); },
  };
}
