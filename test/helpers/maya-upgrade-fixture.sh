#!/usr/bin/env bash
# Emit an isolated PostgreSQL upgrade fixture using the checked-in migration.
set -euo pipefail
cat <<'SQL'
BEGIN;
CREATE SCHEMA vital_maya_upgrade_fixture;
SET LOCAL search_path TO vital_maya_upgrade_fixture;
CREATE TYPE "PaymentProvider" AS ENUM ('paymongo', 'maya');
CREATE TABLE payments (
  id text PRIMARY KEY,
  "paymentProvider" "PaymentProvider" NOT NULL,
  "paymongoPaymentId" text UNIQUE,
  "checkoutSessionId" text,
  "receiptPdf" bytea
);
INSERT INTO payments VALUES
  ('paid', 'paymongo', 'pay_history', 'cs_history', decode('deadbeef', 'hex')),
  ('unknown', 'paymongo', NULL, NULL, NULL);
SQL
cat prisma/integrations/migrations/202611300001_maya_checkout/migration.sql
cat <<'SQL'
DO $$
BEGIN
  IF (SELECT count(*) FROM payments) <> 2 OR NOT EXISTS (
    SELECT 1 FROM payments WHERE id = 'paid' AND "paymentProvider" = 'paymongo'
      AND "providerPaymentId" = 'pay_history' AND "paymongoPaymentId" = 'pay_history'
      AND "checkoutSessionId" = 'cs_history' AND "receiptPdf" = decode('deadbeef', 'hex')
      AND "currentCheckoutOperationId" IS NULL
  ) OR NOT EXISTS (
    SELECT 1 FROM payments WHERE id = 'unknown' AND "paymentProvider" = 'paymongo'
      AND "providerPaymentId" IS NULL AND "checkoutSessionId" IS NULL AND "currentCheckoutOperationId" IS NULL
  ) THEN
    RAISE EXCEPTION 'Maya migration did not preserve legacy payment evidence';
  END IF;
END
$$;
ROLLBACK;
SQL
