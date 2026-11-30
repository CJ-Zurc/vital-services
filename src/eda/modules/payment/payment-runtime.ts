import { createAcknowledgments } from './acknowledgments.js';
import { createPaymentReceipts } from './payment-receipts.js';
import { acknowledgmentNames } from './acknowledgment-names.js';
import type { Pool } from "pg";
import { createBillingAuthority } from "../appointment/appointment-billing.js";
import { createPaymentModule } from "./payment.js";
import {readFileSync} from 'node:fs';
import {createMayaProvider} from './maya-provider.js';
import {createMayaWebhook} from './maya-webhook.js';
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
  const selected=environment.VITAL_PAYMENT_PROVIDER??'paymongo';
  if(!['maya','paymongo'].includes(selected))throw new Error('PAYMENT_PROVIDER_INVALID');
  const key=(name:string)=>{const path=environment[name];if(!path)throw new Error(name+'_REQUIRED');const value=readFileSync(path,'utf8').trim();if(!value)throw new Error(name+'_EMPTY');return value;};
  if(selected==='maya'&&environment.VITAL_MAYA_ENVIRONMENT!=='sandbox')throw new Error('MAYA_SANDBOX_REQUIRED');
  const provider=selected==='maya'?createMayaProvider({publicKey:key('VITAL_MAYA_PUBLIC_KEY_FILE'),secretKey:key('VITAL_MAYA_SECRET_KEY_FILE')}):createPaymongoProvider({secret:environment.PAYMONGO_SECRET_KEY??''});
  const maya=selected==='maya'&&environment.VITAL_MAYA_WEBHOOK_ENABLED==='true'?createMayaWebhook(databases.integrationsPool):undefined;
  const billing=createBillingAuthority(databases.corePool);
  const module=createPaymentModule({ enabled: true, appOrigin, billing,acknowledgmentNames:acknowledgmentNames(environment),
    association:createPaymentAssociation(databases.integrationsPool,createRescheduleAuthority(databases.corePool)),
    store: createPaymentStore(databases.integrationsPool), provider });
  const fonts = {regularPath:environment.VITAL_RECORDS_FONT_REGULAR_FILE??'/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',boldPath:environment.VITAL_RECORDS_FONT_BOLD_FILE??'/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'};
  return {
    ...module,
    async workerTick(){await maya?.drain();return module.workerTick();},
    webhook: selected==='maya'?maya?.receive:createPaymongoWebhook(databases.integrationsPool, environment),
    acknowledgment: createAcknowledgments(databases.integrationsPool, billing, fonts),
    receipt: createPaymentReceipts(databases.integrationsPool, billing, fonts, acknowledgmentNames(environment)),
  };
}
