-- Additive only: historical provider rows and snapshots remain intact.
ALTER TABLE payments ADD COLUMN "providerPaymentId" TEXT, ADD COLUMN "currentCheckoutOperationId" TEXT;
UPDATE payments SET "providerPaymentId"="paymongoPaymentId" WHERE "paymentProvider"='paymongo';
CREATE UNIQUE INDEX payments_provider_payment_key ON payments ("paymentProvider","providerPaymentId");
CREATE UNIQUE INDEX payments_current_checkout_key ON payments ("currentCheckoutOperationId");
CREATE TABLE maya_webhook_notifications (
 id TEXT PRIMARY KEY, "paymentId" TEXT NOT NULL, "referenceNumber" TEXT,
 "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"processedAt" TIMESTAMP(3),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts>=0),"nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX maya_webhook_due_idx ON maya_webhook_notifications("processedAt","nextAttemptAt");
