/** Explicit operator-run, synthetic-data-only provider proof. Never imports dotenv or application databases. */
import { readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createXenditProvider, xenditCheckoutRequest } from '../../src/eda/modules/payment/xendit-provider.js';

async function main() {
  const [action, stateFile, recoveredSession] = process.argv.slice(2);
  if (!stateFile || !['create', 'verify'].includes(action ?? '')) throw new Error('Usage: create|verify STATE_FILE [RECOVERED_SESSION_ID]');
  const keyFile = process.env.VITAL_XENDIT_SECRET_KEY_FILE;
  const businessId = process.env.VITAL_XENDIT_BUSINESS_ID;
  if (!keyFile || !businessId || process.env.VITAL_XENDIT_ENVIRONMENT !== 'test') throw new Error('Test credential file, business ID and test environment required');
  const provider = createXenditProvider({ secretKey: readFileSync(keyFile, 'utf8').trim(), businessId, environment: 'test' });
  if (action === 'create') {
    const origin = new URL(process.env.VITAL_PAYMENT_APP_ORIGIN ?? 'https://example.com');
    if (origin.protocol !== 'https:') throw new Error('HTTPS return origin required');
    const input = { operationId: randomUUID(), appointmentId: randomUUID(), billingLineageId: randomUUID(),
      amountCentavos: 49995, currency: 'PHP' as const, successUrl: origin.origin + '/payment/return',
      cancelUrl: origin.origin + '/payment/return?payment=cancelled' };
    const state = { input, canonicalRequest: xenditCheckoutRequest(input), firstAttemptAt: new Date().toISOString(),
      outcome: 'unknown', observation: null as unknown };
    // Never repeat an uncertain creation. A new file must be explicitly selected for a new test.
    writeFileSync(stateFile, JSON.stringify(state, null, 2), { flag: 'wx', mode: 0o600 });
    state.observation = await provider.createCheckout(input); state.outcome = 'created';
    writeFileSync(stateFile, JSON.stringify(state, null, 2), { mode: 0o600 });
    console.log('Checkout saved in the private state file. Open its checkoutUrl and use Xendit test payment details.');
  } else {
    const state = JSON.parse(readFileSync(stateFile, 'utf8'));
    const id = recoveredSession ?? state.observation?.checkoutSessionId;
    if (!id) throw new Error('Creation outcome unknown. Recover the session ID from Xendit; do not repeat creation.');
    const observation = await provider.retrieveCheckout(id);
    if (observation.referenceNumber !== state.input.operationId || observation.amountCentavos !== state.input.amountCentavos
      || observation.appointmentId !== state.input.appointmentId || observation.billingLineageId !== state.input.billingLineageId) {
      throw new Error('Provider evidence does not match the saved synthetic test');
    }
    state.observation = observation; state.outcome = observation.status;
    writeFileSync(stateFile, JSON.stringify(state, null, 2), { mode: 0o600 });
    console.log(JSON.stringify({ status: observation.status, captured: !!observation.paidAt }));
  }
}
void main().catch(() => { console.error('Sandbox proof did not complete. Preserve the state file for investigation; secrets and provider payloads are intentionally omitted.'); process.exitCode = 1; });
