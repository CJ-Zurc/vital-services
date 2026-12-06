import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { DomainError, type Actor } from "../src/eda/contracts/actor.js";
import type { BillingContext } from "../src/eda/modules/appointment/appointment-billing.js";
import { createPaymentModule, type BillingAuthority, type BillingParticipantIntent } from "../src/eda/modules/payment/payment.js";
import type { CheckoutObservation, PaymentProvider } from "../src/eda/modules/payment/payment-provider.js";
import { joinVitalAppUrl, normalizeVitalAppBaseUrl } from "../src/eda/shared/app-base-url.js";
import { MemoryPaymentStore } from "./helpers/payment-memory.js";

test("normalizeVitalAppBaseUrl accepts bare origins and clean subpaths while rejecting unsafe inputs", () => {
  assert.equal(normalizeVitalAppBaseUrl("https://bgh-one.life/vital"), "https://bgh-one.life/vital");
  assert.equal(normalizeVitalAppBaseUrl("https://bgh-one.life/vital/"), "https://bgh-one.life/vital");
  assert.equal(normalizeVitalAppBaseUrl("https://bgh-one.life:3001/"), "https://bgh-one.life:3001");
  assert.equal(normalizeVitalAppBaseUrl("http://localhost:3001"), "http://localhost:3001");
  assert.equal(
    joinVitalAppUrl("https://bgh-one.life/vital/", "/payment/return?appointment=abc&payment=success"),
    "https://bgh-one.life/vital/payment/return?appointment=abc&payment=success",
  );

  for (const invalid of [
    "",
    "http://bgh-one.life/vital",
    "https://user:pass@bgh-one.life/vital",
    "https://bgh-one.life/vital?foo=bar",
    "https://bgh-one.life/vital#frag",
    "https://bgh-one.life/vital/../admin",
    "https://bgh-one.life/vital/./check",
    "https://bgh-one.life/vital//double",
    "https://bgh-one.life/vital/%2e%2e",
  ]) {
    assert.throws(() => normalizeVitalAppBaseUrl(invalid));
  }
});

test("createPaymentModule preserves subpath prefix in checkout success and cancel return URLs", async () => {
  const store = new MemoryPaymentStore();
  const appointmentId = randomUUID();
  const context: BillingContext = {
    appointmentId,
    billingLineageId: randomUUID(),
    appointmentVersion: 1,
    associationVersion: 1,
    patientAuthId: randomUUID(),
    doctorAuthId: randomUUID(),
    consultationType: "virtual",
    amountCentavos: 50000,
    currency: "PHP",
    status: "approved",
    payable: true,
    reviewRequired: false,
    scheduledAt: new Date(Date.now() + 172800000),
    intentId: randomUUID(),
  };
  const billing: BillingAuthority = {
    async authorize() { return { ...context }; },
    async prepare() { return { ...context }; },
    async current() { return { ...context }; },
    async verifyIntent() { return { ...context }; },
    async assertAdmin() {},
    async committedIntent() { throw new DomainError(503, "GATED", "Unused."); },
  };
  const captured: Array<{ successUrl: string; cancelUrl: string }> = [];
  const provider: PaymentProvider = {
    kind: "xendit",
    async createCheckout(input) {
      captured.push({ successUrl: input.successUrl, cancelUrl: input.cancelUrl });
      const observation: CheckoutObservation = {
        checkoutSessionId: "ps_subpath",
        checkoutUrl: "https://checkout-staging.xendit.co/sessions/ps_subpath",
        paymentIntentId: null,
        paymentId: null,
        status: "pending",
        checkoutState: "active",
        amountCentavos: context.amountCentavos,
        currency: "PHP",
        paidAt: null,
        livemode: false,
        appointmentId,
        billingLineageId: context.billingLineageId,
      };
      return observation;
    },
    async retrieveCheckout() { throw new Error("unused"); },
    async expireCheckout() { throw new Error("unused"); },
    async createRefund() { throw new Error("unused"); },
    async retrieveRefund() { throw new Error("unused"); },
  };

  const module = createPaymentModule({
    store,
    billing,
    provider,
    appOrigin: "https://bgh-one.life/vital/",
    enabled: true,
  });
  const actor: Actor = {
    authId: context.patientAuthId,
    role: "patient",
    serviceId: "vital-web",
    scopes: ["payments.checkout"],
    resource: appointmentId,
    correlationId: randomUUID(),
    isSuperAdmin: false,
  };
  await module.checkout(actor, appointmentId, { operationId: randomUUID(), requestHash: "a".repeat(64) });
  assert.deepEqual(captured, [
    {
      successUrl: `https://bgh-one.life/vital/payment/return?appointment=${appointmentId}&payment=success`,
      cancelUrl: `https://bgh-one.life/vital/payment/return?appointment=${appointmentId}&payment=cancelled`,
    },
  ]);

  assert.throws(
    () => createPaymentModule({ store, billing, provider, appOrigin: "https://bgh-one.life/vital/../oops", enabled: true }),
    /PAYMENT_APP_ORIGIN_INVALID/,
  );
  const unusedIntent: BillingParticipantIntent | undefined = undefined;
  assert.equal(unusedIntent, undefined);
});
