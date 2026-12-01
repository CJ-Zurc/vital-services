import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const connectionString = process.env.EDA_TEST_XENDIT_DATABASE_URL;
test('Xendit additive migration preserves historical payment identifiers and enforces inbox deduplication',
  { skip: !connectionString }, async () => {
    const url = new URL(connectionString!);
    if (process.env.EDA_TEST_ISOLATED !== 'yes' || !/^\/vital_xendit_test_[a-z0-9_]+$/.test(url.pathname)) {
      throw new Error('Only explicitly isolated vital_xendit_test_* databases are permitted');
    }
    const schema = 'xendit_fixture_' + randomUUID().replaceAll('-', '');
    const client = new pg.Client({ connectionString });
    await client.connect();
    try {
      await client.query(`CREATE SCHEMA ${schema}`);
      await client.query(`SET search_path TO ${schema}`);
      await client.query(`CREATE TYPE "PaymentProvider" AS ENUM ('paymongo','maya');
        CREATE TABLE payments(id TEXT PRIMARY KEY,"paymentProvider" "PaymentProvider", "providerPaymentId" TEXT, "receiptPdf" BYTEA);
        INSERT INTO payments VALUES ('history','paymongo','pay_history',decode('deadbeef','hex'))`);
      // Separate statements/commits allow PostgreSQL's new enum value to become usable.
      await client.query(readFileSync(new URL('../prisma/integrations/migrations/202612010001_xendit_checkout/migration.sql', import.meta.url), 'utf8'));
      const row = (await client.query('SELECT *,encode("receiptPdf",\'hex\') AS pdf FROM payments WHERE id=\'history\'')).rows[0];
      assert.equal(row.providerPaymentId, 'pay_history'); assert.equal(row.pdf, 'deadbeef');
      assert.deepEqual(row.xenditCaptureIds, []);
      await client.query(`INSERT INTO payments(id,"paymentProvider") VALUES ('new','xendit');
        INSERT INTO xendit_webhook_notifications(id,event,reference) VALUES('one','payment.capture','operation');
        INSERT INTO xendit_webhook_notifications(id,event,reference) VALUES('one','payment.capture','operation') ON CONFLICT DO NOTHING`);
      assert.equal((await client.query('SELECT COUNT(*)::int AS n FROM xendit_webhook_notifications')).rows[0].n, 1);
    } finally {
      // Generated test schema only; never a database reset or a runtime schema.
      await client.query('SET search_path TO public');
      await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await client.end();
    }
  });
