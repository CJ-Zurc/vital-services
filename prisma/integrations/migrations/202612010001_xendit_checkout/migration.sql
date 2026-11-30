-- Additive: never rewrite historical providers, snapshots or attempts.
ALTER TYPE "PaymentProvider" ADD VALUE IF NOT EXISTS 'xendit';
ALTER TABLE payments ADD COLUMN "xenditPaymentRequestId" TEXT,
  ADD COLUMN "xenditCaptureIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
CREATE TABLE xendit_webhook_notifications (
  id TEXT PRIMARY KEY, event TEXT NOT NULL, "sessionId" TEXT, "paymentId" TEXT,
  "paymentRequestId" TEXT, reference TEXT,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processedAt" TIMESTAMP(3), "leaseUntil" TIMESTAMP(3),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts>=0),
  "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX xendit_webhook_due_idx ON xendit_webhook_notifications("processedAt","nextAttemptAt");
CREATE INDEX xendit_webhook_reference_idx ON xendit_webhook_notifications(reference);
