import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createXenditProvider, xenditCentavos, xenditCheckoutRequest, xenditCheckoutUrl } from '../src/eda/modules/payment/xendit-provider.js';

const input = { operationId: randomUUID(), appointmentId: randomUUID(), billingLineageId: randomUUID(),
  amountCentavos: 49995, currency: 'PHP' as const, successUrl: 'https://vital.test/payment/return',
  cancelUrl: 'https://vital.test/payment/return?cancel=1' };
const id = 'ps-' + 'a'.repeat(24), pid = 'py-' + randomUUID();
const active = { payment_session_id: id, reference_id: input.operationId, business_id: 'merchant',
  session_type: 'PAY', currency: 'PHP', country: 'PH', amount: 499.95, status: 'ACTIVE',
  payment_link_url: 'https://checkout-staging.xendit.co/sessions/' + id,
  metadata: { appointmentId: input.appointmentId, billingLineageId: input.billingLineageId } };
const completed = { ...active, status: 'COMPLETED', payment_id: pid, payment_request_id: 'pr-' + randomUUID() };
const payment = { payment_id: pid, payment_request_id: completed.payment_request_id, business_id: 'merchant',
  country: 'PH', currency: 'PHP', status: 'SUCCEEDED', request_amount: 499.95,
  captures: [{ capture_id: 'cap-' + randomUUID(), capture_amount: 499.95, capture_timestamp: '2026-12-01T01:00:00Z' }] };
function provider(fetcher: typeof fetch) {
  return createXenditProvider({ environment: 'test', secretKey: 'xnd_development_fixture', businessId: 'merchant', fetcher });
}

test('Xendit request contains exact PHP amount, two channels, and no clinical fields', () => {
  const body = xenditCheckoutRequest(input);
  assert.equal(body.amount, 499.95);
  assert.equal(body.reference_id, input.operationId);
  assert.deepEqual(body.allowed_payment_channels, ['CARDS', 'GCASH']);
  assert.equal(body.allow_save_payment_method, 'DISABLED');
  assert.equal(xenditCentavos(body.amount), input.amountCentavos);
  for (const value of [0, -1, 1.001, NaN, Infinity, '1e3']) assert.throws(() => xenditCentavos(value));
});

test('Xendit accepts only hosted test checkout URLs', () => {
  assert.equal(xenditCheckoutUrl(active.payment_link_url), active.payment_link_url);
  for (const url of ['https://checkout.xendit.co/a', 'https://dev.xen.to.evil.test/a',
    'https://user@dev.xen.to/a', 'https://dev.xen.to:443/a', 'https://dev.xen.to/\\evil', 'http://dev.xen.to/a']) {
    assert.throws(() => xenditCheckoutUrl(url));
  }
});

test('Xendit creation remains pending; retrieval checks successful capture separately', async () => {
  const calls: string[] = [];
  const p = provider(async (url, options) => {
    calls.push(String(url));
    assert.equal(new Headers(options?.headers).get('Authorization'), 'Basic ' + Buffer.from('xnd_development_fixture:').toString('base64'));
    return Response.json(options?.method === 'POST' ? active : String(url).includes('/v3/') ? payment : completed);
  });
  assert.equal((await p.createCheckout(input)).status, 'pending');
  const paid = await p.retrieveCheckout(id);
  assert.equal(paid.status, 'paid');
  assert.equal(paid.paymentId, pid);
  assert.equal(paid.paidAt, new Date(payment.captures[0]!.capture_timestamp).toISOString());
  assert.equal(calls.at(-1), 'https://api.xendit.co/v3/payments/' + pid);
});

test('Xendit rejects mismatched capture evidence and merchant identities', async () => {
  for (const invalid of [{ ...payment, business_id: 'foreign' }, { ...payment, status: 'AUTHORIZED' },
    { ...payment, request_amount: 400 }, { ...payment, captures: [] },
    { ...payment, captures: [...payment.captures, ...payment.captures] },
    { ...payment, payment_request_id: 'different' }]) {
    await assert.rejects(provider(async url => Response.json(String(url).includes('/v3/') ? invalid : completed)).retrieveCheckout(id));
  }
  await assert.rejects(provider(async () => Response.json({ ...active, business_id: 'foreign' })).retrieveCheckout(id));
});

test('Xendit rejects live credentials; transport ambiguity is not a definitive failure', async () => {
  assert.throws(() => createXenditProvider({ environment: 'live', secretKey: 'xnd_production_fixture', businessId: 'merchant' }));
  const p = provider(async () => { throw new Error('sensitive transport information'); });
  await assert.rejects(p.createCheckout(input), (error: unknown) => {
    assert.equal((error as { definite: boolean }).definite, false);
    assert.equal((error as Error).message, 'XENDIT_RESPONSE_OR_TRANSPORT_ERROR');
    return true;
  });
  await assert.rejects(p.createRefund(), /XENDIT_REFUND_OUT_OF_SCOPE/);
});

test('Xendit runtime uses mounted test secrets without requiring Maya or PayMongo configuration', async () => {
  const { paymentRuntime } = await import('../src/eda/modules/payment/payment-runtime.js');
  const directory = mkdtempSync(join(tmpdir(), 'vital-xendit-'));
  const key = join(directory, 'key'), token = join(directory, 'token');
  writeFileSync(key, 'xnd_development_fixture'); writeFileSync(token, 'test-token');
  try {
    const environment = { VITAL_EDA_ENABLED: 'true', VITAL_EDA_PAYMENT_ENABLED: 'true',
      VITAL_PAYMENT_PROVIDER: 'xendit', VITAL_XENDIT_ENVIRONMENT: 'test',
      VITAL_XENDIT_SECRET_KEY_FILE: key, VITAL_XENDIT_WEBHOOK_TOKEN_FILE: token,
      VITAL_XENDIT_BUSINESS_ID: 'merchant', VITAL_PAYMENT_APP_ORIGIN: 'https://vital.test' };
    assert.ok(paymentRuntime({ corePool: {} as never, integrationsPool: {} as never }, environment));
    assert.throws(() => paymentRuntime({ corePool: {} as never, integrationsPool: {} as never },
      { ...environment, VITAL_XENDIT_ENVIRONMENT: 'live' }), /XENDIT_TEST_CREDENTIALS_REQUIRED/);
  } finally { unlinkSync(key); unlinkSync(token); rmdirSync(directory); }
});
