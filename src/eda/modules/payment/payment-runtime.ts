import { createAcknowledgments } from './acknowledgments.js';
import { createPaymentReceipts } from './payment-receipts.js';
import { acknowledgmentNames } from './acknowledgment-names.js';
import type { Pool } from "pg";
import { createBillingAuthority } from "../appointment/appointment-billing.js";
import { createPaymentModule } from "./payment.js";
import {readFileSync} from 'node:fs';
import { createXenditProvider } from './xendit-provider.js';
import { createXenditWebhook } from './xendit-webhook.js';
import { createPaymongoProvider } from "./payment-provider.js";
import { createPaymentStore } from "./payment-store.js";
import { createPaymongoWebhook } from "./paymongo-webhook.js";
import { createPaymentAssociation } from "./payment-association.js";
import { createRescheduleAuthority } from "../appointment/appointment-saga-authority.js";

export function paymentRuntime(databases: { corePool: Pool; integrationsPool: Pool }, environment = process.env) {
  if (environment.VITAL_EDA_PAYMENT_ENABLED !== "true") {
    if (environment.VITAL_EDA_PAYMENT_RECONCILE_ENABLED === "true") throw new Error("PAYMENT_RECONCILIATION_WITHOUT_OWNER");
    return undefined;
  }
  if (environment.VITAL_EDA_ENABLED !== "true") throw new Error("PAYMENT_RUNTIME_DISABLED");
  const appOrigin = environment.VITAL_PAYMENT_APP_ORIGIN;
  if (!appOrigin || environment.NODE_ENV === "production" && !appOrigin.startsWith("https://")) throw new Error("PAYMENT_APP_ORIGIN_REQUIRED");
  const selected=environment.VITAL_PAYMENT_PROVIDER??'xendit';
  if(!['xendit','paymongo'].includes(selected))throw new Error('PAYMENT_PROVIDER_INVALID_OR_RETIRED');
  const key=(name:string)=>{const path=environment[name];if(!path)throw new Error(name+'_REQUIRED');const value=readFileSync(path,'utf8').trim();if(!value)throw new Error(name+'_EMPTY');return value;};
  const xendit=selected==='xendit'?createXenditWebhook(databases.integrationsPool,
    key('VITAL_XENDIT_WEBHOOK_TOKEN_FILE'), environment.VITAL_XENDIT_BUSINESS_ID??''):undefined;
  const provider=selected==='xendit'?createXenditProvider({secretKey:key('VITAL_XENDIT_SECRET_KEY_FILE'),
    businessId:environment.VITAL_XENDIT_BUSINESS_ID??'',environment:environment.VITAL_XENDIT_ENVIRONMENT??'',
    lookupSession:reference=>xendit!.lookupSession(reference)}):createPaymongoProvider({secret:environment.PAYMONGO_SECRET_KEY??''});
  const billing=createBillingAuthority(databases.corePool);
  const module=createPaymentModule({ enabled: true, appOrigin, billing,acknowledgmentNames:acknowledgmentNames(environment),
    association:createPaymentAssociation(databases.integrationsPool,createRescheduleAuthority(databases.corePool)),
    store: createPaymentStore(databases.integrationsPool), provider });
  const fonts = {regularPath:environment.VITAL_RECORDS_FONT_REGULAR_FILE??'/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',boldPath:environment.VITAL_RECORDS_FONT_BOLD_FILE??'/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'};
  return {
    ...module,
    async workerTick(){await xendit?.drain(async operationId=>{
      const rows=await databases.integrationsPool.query('SELECT "paymentId" FROM payment_operations WHERE id=$1',[operationId]);
      if(!rows.rows[0])throw new Error('XENDIT_ATTEMPT_UNMATCHED');
      await module.reconcileProviderAttempt(rows.rows[0].paymentId,operationId);
    });return module.workerTick();},
    webhook: selected==='xendit'?(environment.VITAL_XENDIT_WEBHOOK_ENABLED==='true'?xendit?.receive:undefined):createPaymongoWebhook(databases.integrationsPool, environment),
    acknowledgment: createAcknowledgments(databases.integrationsPool, billing, fonts),
    receipt: createPaymentReceipts(databases.integrationsPool, billing, fonts, acknowledgmentNames(environment)),
  };
}
