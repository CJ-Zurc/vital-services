import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { Actor } from '../src/eda/contracts/actor.js';
import { createXenditWebhook } from '../src/eda/modules/payment/xendit-webhook.js';

test('Xendit notifications authenticate before persistence, strip clinical data, and deduplicate', async () => {
  const keys = new Set<string>(); let writes = 0;
  const pool = { query: async (_sql: string, params: unknown[]) => {
    assert.ok(!JSON.stringify(params).includes('patient-name'));
    keys.add(String(params[0])); writes++; return { rows: [] };
  } } as unknown as Pool;
  const webhook = createXenditWebhook(pool, 'test-token', 'merchant');
  const actor: Actor = { authId: randomUUID(), role: 'service', serviceId: 'vital-web', isSuperAdmin: false,
    resource: 'payments:xendit-webhook', scopes: ['payments.webhook.receive'], correlationId: randomUUID() };
  const notification = { event: 'payment_session.completed', business_id: 'merchant',
    data: { payment_session_id: 'ps-' + 'a'.repeat(24), reference_id: randomUUID(), patient: 'patient-name' } };
  await assert.rejects(webhook.receive(actor, { token: 'forged', notification }));
  await assert.rejects(webhook.receive({ ...actor, role: 'patient' }, { token: 'test-token', notification }));
  await assert.rejects(webhook.receive(actor, { token: 'test-token', notification: { ...notification, business_id: 'foreign' } }));
  assert.equal(writes, 0);
  await webhook.receive(actor, { token: 'test-token', notification });
  await webhook.receive(actor, { token: 'test-token', notification });
  assert.equal(keys.size, 1);
  const expiry = { ...notification, event: 'payment_session.expired', created: '2026-12-01T08:00:00Z',
    data: { ...notification.data, payment_id: null, payment_request_id: null, latest_payment_request_id: null } };
  await webhook.receive(actor, { token: 'test-token', notification: expiry });
  await webhook.receive(actor, { token: 'test-token', notification: { ...expiry, created: '2026-12-01T08:01:00Z' } });
  assert.equal(keys.size, 2);
  const broken = createXenditWebhook({ query: async () => { throw new Error('db down'); } } as unknown as Pool, 'test-token', 'merchant');
  await assert.rejects(broken.receive(actor, { token: 'test-token', notification }));
});
