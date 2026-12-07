import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const scriptDir = dirname(fileURLToPath(import.meta.url));
const lowerWeb = resolve(scriptDir, '../../../vital-web');
const web = existsSync(lowerWeb) ? lowerWeb : resolve(scriptDir, '../../../VITAL_WEB');
const uuid = '12345678-1234-4123-8123-123456789abc';
const methods = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);
// Git checkout line endings must not change the reviewed source identity.
const hash = text => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');
// A review snapshot, not a parity certificate. Changes require a fresh source review.
const reviewedHashes = Object.freeze({
  'lib/use-portal-pagination.ts': '0ee8ee6dcc3c9e8861325be2bb855cda19ec81ad649313498cbca5f24d235368',
  'tests/auth-profile-batch.test.ts': '5517e3609e0e92d80a4164d16317dbe31513aae71bff6bf82495d382c54c44d0',
  'lib/eda/read-envelope.ts': '5f101f810df96c389267cb0c41c8e3a260e9ba920dea7ff4c3b27df6db4a08fb',
  'lib/auth-profile-batch.ts': '94f2213f86372f1bf5ff55b714e1ee87c477dd711388a048eb5204ad195e8bbf',
  'lib/portal-read.ts': '6323b1dd8bcb49c9fa828adde37155f7c2780f1729b1132e0bb9134b9d5e7d1f',
  'lib/inflight-read.ts': 'b7a684e2b9f4813f3846be76ef95c77f3dec719e8f9c2bf8fa6087e49ef56b9c',
  'tests/inflight-read.test.ts': '8f9280cd4fe8341446d3a63e8158408530cf9a73efa315927c3c7a15baea4bcf',
  'tests/portal-fetching.test.ts': 'b60dedd0fbd79afe2ca1356bd5156567aaf11a15e4516648c55f81a783c053c2',
  'lib/eda/patient-summaries.ts': 'e96b9aa6d3d08784c27930825bcf44382513bb96ca6a693cea8192826e1fd667',
  'lib/eda/calendar-read.ts': '603242900d74ff6b6de776613e95888495d677601a362f96d5f4aacd56b7e3e5',
  'lib/eda/appointment-summaries.ts': '1f065b87cd17c8bb9d94d798bc1e8207e183e3a44f5b6487e4c6f80315cbd7a0',
  'app/api/documents/medical-certificate/[documentId]/route.ts': '5393bbab074cec8a776a6add7e0c556b1ebf1ff5e257c380e6c67f7dd04524ae',
  'app/api/documents/medical-certificate/[documentId]/file/route.ts': '5393bbab074cec8a776a6add7e0c556b1ebf1ff5e257c380e6c67f7dd04524ae',
  'tests/symptom-report-bff.test.ts': 'd3a7bb234aed331a297e4c7aa2001a98d1f0d22a8ec49f81d1c0021964c4ac20',
  'lib/symptom-report.ts': 'c03670f70accfa666b76506ff2e271ed6e65dfa140b0a1991e4106c3d594e0c5',
  'app/api/admin/analytics/symptoms/export/route.ts': 'c53e21d27c98cd9d53b644de4024e67069999b653540ee7138d1ab76ba0baa56',
  'app/api/admin/analytics/symptoms/route.ts': '603574f8aa1bc219ae1b5eebaaba8dfb1a3bfe79eb95bb7fc2213d93889b87a4',
  'tests/patient-record-status.test.ts': 'a1f2857497d9267c45b9bad15cc3cb155dd210c02f1b3e675a05106bb1aa29f9',
  'components/ui/PatientRecordStatus.tsx': 'e5e24963e3fa913fb5bbc41b67912ef473b9a14909323066cb8b6e4f41f6253b',
  'lib/patient-record-status.ts': 'ce610ef698140018be72001ca4efca0091652c71fbd399480391a395e74d8733',
  'lib/payment-checkout.ts': '16ba2447c3f46a63f38440e4651408bd5d97c64e64bdfaa87f043853f42ce9b2',
  'tests/xendit-webhook.test.ts': '79f2c5703273895a8d2caedafadc687b47813b1d11dd54908d64c62c1917e9da',
  'lib/xendit-webhook.ts': 'a5c5aa5d84254956923cb103660a19655347c70bcdff2b559e8d133210700444',
  'app/api/webhooks/xendit/route.ts': 'c42ff4498b77a346834d0f4a2a7059007faa9ceecbac69a7a3d216acd11fce5b',
  'app/api/admin/dashboard/specialties/route.ts': '86a1941da8ce20d9fedd7d607c3da728b441a5d1e0a2f92f0cd0bd53c01a7776',
  'app/api/admin/dashboard/satisfaction/route.ts': '86a1941da8ce20d9fedd7d607c3da728b441a5d1e0a2f92f0cd0bd53c01a7776',
  'app/api/admin/dashboard/collections/route.ts': '86a1941da8ce20d9fedd7d607c3da728b441a5d1e0a2f92f0cd0bd53c01a7776',
  'tests/admin-reporting-bff.test.ts': '851cc4db5d07a35dc5535ed529f8ae981f8dbd87a76a356c51aef6fbb4cc8309',
  'lib/admin-reporting.ts': '96bd5923d70a2dc17191ecbfc5764901222b5483e4d0d3d2aefbe179db1938aa',
  'lib/eda/onboarding-prefill.ts': 'b5c305b87c082f703769240e7d435975b50bbdb5f88293c886ed40840b1ceb4f',
  'app/api/patient/profile/onboarding-prefill/route.ts': 'b1270e2f40208b9713f1d4a3d557cf829affec7315d13ca53f5b3cada2181cba',
  'tests/ehr-lifecycle.test.ts': '707db67f4cf96e0a530caca87cedc02297636c279cece57854f7c13e17633f6b',
  'app/api/doctor/appointments/[appointmentId]/ehr/final-diagnosis/route.ts': '594f402c74314f494f1e68bd2b952bd6b1bbb05d050772fa98f3834fc72fe70c',
  'app/api/doctor/appointments/[appointmentId]/ehr/status/route.ts': 'e359968bda4348f05038d5236345d2370cec6f732537389150b168d476567b00',
  'app/api/doctor/appointments/[appointmentId]/ehr/retry/route.ts': '45e5d443d9eddd41625ab6084d28ca02c451f2ff30dc039b7e9efd4850d532f9',
  'app/api/patient/appointments/[appointmentId]/ehr/status/route.ts': 'e359968bda4348f05038d5236345d2370cec6f732537389150b168d476567b00',
  'lib/eda/doctor-directory-query.ts': '3f76081d76b0d5a96a6a6e953565a146fa6410ee29733abc7e938680361f4f97',
  'lib/rating-criteria.ts': 'f70fe4f727c8c442639ea451eb2cd930e5dc22e7064b5724c37c8f2d924919d1',
  'lib/eda/admin-doctors-bff.ts': '09b1ae0e44153fa728b5e42df717a6eae8f63616539c19a03e4e237e5e95808e',
  'tests/doctor-profile-ratings-pagination.test.ts': 'e5a1dfc24ba7b5a99e8c84c143a8a2a2a8605925d2a35c6741b247efba3b0ad5',
  'lib/eda/dispute-bff.ts': 'e9ad3af0f9032008d903bee4dcf1abd2fdac66fda0d434a6e5f019eecc0c2128',
  'lib/dispute-contract.ts': '0da8a370a3b087651de91254fe588915d44bda767ccef730cd226194ffcd6c04',
  'app/integrations/v1/trace-disputes/[action]/route.ts': '6444bc8d823abcd237b8b7c18d42e75baf324fe11cd9102b3bf872ef7442e778',
  'app/api/patient/appointments/[appointmentId]/reject-completion/route.ts': '555fb2d25e1e0c10d3a1c15dda761b042b0471ce39a13cacd21fb48ea187bd0c',
  'app/api/patient/appointments/[appointmentId]/dispute-evidence/route.ts': '9fd5ce68b2381f69f1dbb1de6a61c71e6cc58147c5d1d67ee9ad810be4d7e1d9',
  'app/api/patient/appointments/[appointmentId]/appeal/route.ts': '7c77bbec147f48986580f6293c3ea7b9fba0fadf94a17709fcf418db1a773f92',
  'app/api/patient/appointments/[appointmentId]/appeal-status/route.ts': '73ba93e82b2c7ebbcaedaca955dc8c65e8c029eb0bf3a5e6e5af1064739273e7',
  'app/api/patient/appointments/[appointmentId]/acknowledge/route.ts': '2a91c15bd1bff270740818a421179457d2b9346514fce94b80d7ebdb783c80b3',
  'app/api/admin/disputes/route.ts': '98cae6af921303b4238bfb1b9c1978e11a2787a109c764434fa42ab7f5a70e81',
  'tests/dashboard-charts.test.ts': '10de219cdbf25e38dd76ee1fdd967f7f0f8d6809da69441b22bc3fd21b88d1a1',
  'tests/admin-dashboard-bff.test.ts': '8b6a1d7081929a464ee94ac0e95979743e9da2534e50317a06c1da94dd778722',
  'lib/admin-dashboard.ts': '8df013abe875bf918a2364fd71dd747d350609a324595e5d6114cb794febe6ee',
  'lib/profile-picture.ts': '8880c1166bea38107783059a0de0dab496d76771b1961fb57225b79166a07e07',
  'app/api/admin/analytics/patterns/route.ts': '802cf41e16091444bbc6762a4674ec1b9026c4edc502e1cce5d1a5192e63c511',
  'app/api/patient/appointments/[appointmentId]/booking-acknowledgment/route.ts': '9de6a1b74e15e7871d4ac9fb2512b68ac2d679e7aa022fa5d8aba403b73e5232',
  'app/api/patient/appointments/[appointmentId]/booking-acknowledgment/file/route.ts': '9de6a1b74e15e7871d4ac9fb2512b68ac2d679e7aa022fa5d8aba403b73e5232',
  'app/api/doctor/appointments/[appointmentId]/no-show/route.ts': '1d6de2b7c1172e1525b28e3bd9f029fa1962c29c4edede2ac345483d52ae00da',
  'app/api/doctor/appointments/[appointmentId]/booking-acknowledgment/route.ts': '9de6a1b74e15e7871d4ac9fb2512b68ac2d679e7aa022fa5d8aba403b73e5232',
  'app/api/doctor/appointments/[appointmentId]/booking-acknowledgment/file/route.ts': '9de6a1b74e15e7871d4ac9fb2512b68ac2d679e7aa022fa5d8aba403b73e5232',
  'lib/eda/booking-acknowledgment-bff.ts': '0bf910a90e5cb28815bace04685b3f242c0a77de0967e780811b9272c215c483',
  'tests/audit-bff.test.ts': '6f14ea6f62b3b70fafa2fef80410420f6c45dc2c977d3a03f42daa20abb73a6d',
  'lib/eda/audit-bff.ts': 'c619eb562a710bb09ceb182f96987ba71754ade13b47ae712f44894fbc463463',
  'app/api/admin/audit-logs/export/route.ts': 'a5e810c29912b92829c124dc619f9bfa382f41043131cba8afa09f98f8459a49',
  'app/api/admin/audit-logs/route.ts': '60c155976ad3e852c31dddadea4a2ea76f5060c1839076f1e2277bf442cef74e',
  'lib/eda/intelligence-bff.ts': 'a6b9f7cdbb131a7f2a4a7eccae854bafb045f9b2012672f18e5a3854e604b0d3',
  'lib/eda/intelligence-paths.ts': '39768456924e92afac07ca8481407b29088c7489d0f9c7a07d5905c53ea56a40',
  'tests/intelligence-paths.test.ts': 'ef9802b3d1408623832841b706e1e8a4ed0e9693682827e5a99a6aaef1fb6a4e',
  'tests/intelligence-departments.test.ts': 'ff4912c60f6ef9fc1169be3183dffefd643d1bc3b0e956040cb0fcff1000b462',
  'app/api/admin/ai/sandbox/analyze/route.ts': '693fc030699cace12bc77db386e8776bdc48c8e7fa87d0cd8db536578fb36abf',
  'app/api/admin/ai/sandbox/catalog/route.ts': '8feaf7039304c5b768c16a6ff544cd8ecf7a76b03a0f0dbc9e0445f76be5cac8',
  'app/api/admin/ai/sandbox/confirm/route.ts': '53626f3bae5152099d0a182fad144fa7fa9141122256a1af96436ed984e0061f',
  'app/api/admin/ai/sandbox/recommendations/route.ts': '421dc7d1844d5f89ff1719da7332ae3420cc382d00ab5bb1b7cabbdef7cf39bf',
  'app/api/admin/ai/sandbox/route.ts': '70c155a326dad2d8e672cbf3260d783a9b59e7d8361fa085908cee809f43651c',
  'app/api/admin/ai/sandbox/status/route.ts': '829bcacc9ef0fb44b3d0f28ae7937f137161fa0f2184e271a3a4861074df6cce',
  'app/api/admin/analytics/clusters/label/route.ts': '3798dd2b5fe72932246f7564702cdec14740c6e340a157e08b46e0f6f155e356',
  'app/api/doctor/ai/sandbox/analyze/route.ts': '693fc030699cace12bc77db386e8776bdc48c8e7fa87d0cd8db536578fb36abf',
  'app/api/doctor/ai/sandbox/catalog/route.ts': '8feaf7039304c5b768c16a6ff544cd8ecf7a76b03a0f0dbc9e0445f76be5cac8',
  'app/api/doctor/ai/sandbox/confirm/route.ts': '53626f3bae5152099d0a182fad144fa7fa9141122256a1af96436ed984e0061f',
  'app/api/doctor/ai/sandbox/recommendations/route.ts': '421dc7d1844d5f89ff1719da7332ae3420cc382d00ab5bb1b7cabbdef7cf39bf',
  'app/api/doctor/ai/sandbox/route.ts': '70c155a326dad2d8e672cbf3260d783a9b59e7d8361fa085908cee809f43651c',
  'app/api/doctor/ai/sandbox/status/route.ts': '829bcacc9ef0fb44b3d0f28ae7937f137161fa0f2184e271a3a4861074df6cce',
  'app/api/doctor/appointments/[appointmentId]/access/redeem/route.ts': '54371286d34638e5fef8702061b0b1227c51b6acb23896cbc5a1c05312e22434',
  'app/api/doctor/appointments/[appointmentId]/access/route.ts': 'c489d39ec35cad32f87379246ae9252919796a9a1462f19b134e743f2b1cb98f',
  'app/api/doctor/appointments/[appointmentId]/intake-brief/route.ts': '8ca6f0ff1c41f9eb6d3b1c56e7595e89bd560f364886b49f83c360ea7ce782e4',
  'app/api/patient/appointments/[appointmentId]/access/code/route.ts': 'c489d39ec35cad32f87379246ae9252919796a9a1462f19b134e743f2b1cb98f',
  'app/api/patient/appointments/[appointmentId]/access/reissue/route.ts': '54371286d34638e5fef8702061b0b1227c51b6acb23896cbc5a1c05312e22434',
  'app/api/patient/appointments/[appointmentId]/access/route.ts': 'c489d39ec35cad32f87379246ae9252919796a9a1462f19b134e743f2b1cb98f',
  'app/api/patient/appointments/[appointmentId]/access/withdraw/route.ts': '54371286d34638e5fef8702061b0b1227c51b6acb23896cbc5a1c05312e22434',
  'app/api/patient/intakes/analyze/route.ts': '8c2b19f5e26d108a524b7600d9ddee22de6b668f9538616cc4d205c4d9ea3200',
  'app/api/patient/intakes/catalog/route.ts': '6a41092705fb30d9f4cc325def5d1e6c995891d4b333543831057a25f2e7d7cc',
  'app/api/patient/intakes/config/route.ts': 'e21ef4fd030330c46d7cb7365f22049128bfd2735a58bf394b0b8253da267393',
  'app/api/patient/intakes/confirm/route.ts': 'a59d9031bb5fc591d3357e3213463f476f69bb67e14a5bc07f77a3c90b57fc8b',
  'app/api/patient/intakes/recommendations/route.ts': 'd73b7c31a18aae5041f223cd9f2462087828550967c6f06371891335f8466344',
  'app/api/patient/intakes/route.ts': '24290b658912ee2fa86e869d96185ee7a1b8b894cff87b08226cbbef946f22c4',
  'app/api/patient/intakes/status/route.ts': '001137ff9ebd109e82dab56d0daab8bec65a56d0f525c47eb02a12b6995f105b',
  'app/api/doctor/date-blocks/batch/route.ts': 'ab10c50e04e09a6e7b06a4d9b0eb1e9cd28aca592a940bd0462a0c1f9899746b',
  'app/api/doctor/date-blocks/preview/route.ts': 'ab10c50e04e09a6e7b06a4d9b0eb1e9cd28aca592a940bd0462a0c1f9899746b',
  'tests/eda-appointment-revisions.test.ts': 'ed1d5aa3a63c254a5e3e385d040422faea2c4b2a221b2f1ba3a3863fb20bda1b',
  'lib/eda/notification-inbox.ts': 'eeb168b2ef6228b97257fcd9da8544065baf5407e5fe9e2a8d4dae7b55067f80',
  'lib/eda/notification-inbox-bff.ts': '4da9b10b897e8c7bf1e9f02c0d5d5b665275c24748dfe985118dd581af52189c',
  'lib/eda/appointment-revisions-paths.ts': '53eea2f02e95178b6d1304e175e5b31761d12401e5cc13573e40cb786134e59c',
  'lib/eda/appointment-revisions-bff.ts': 'fe06c5d27d1da9e39b03355957b2833f746400a18c7313fc3ff69222b1d62343',
  'app/api/notifications/route.ts': '2cfa24b7cc20971922d304a3c08e1940a9cdb5e7a997ff557c8d408fdf3a1a16',
  'app/api/notifications/[notificationId]/read/route.ts': 'd9118796de4983b47778a22e6fd2717b42ce6770c33dcb467b00c918de825561',
  'app/api/doctor/appointments/[appointmentId]/chief-complaint/route.ts': 'ac475cbe2a7749795dd331fd0bffb9ebe4fbae2294a411d6c68e12cf3a6e09a7',
  'app/api/appointments/[appointmentId]/chief-complaint/route.ts': '5cad957232ae57112581c66a3294e739aad081fd15c63ca5fcde52147039e7b2',
  'app/api/admin/doctors/[authId]/ratings/route.ts': '5cad957232ae57112581c66a3294e739aad081fd15c63ca5fcde52147039e7b2',
  'lib/eda/admin-directory.ts': 'e7663dca00ddb256af96e4f4ca92619281d87b9c580781192df61ab224d3f9a3',
  'app/api/admin/patients/route.ts': 'e36a083c52d0c5d8e7709b01886c82a805e1945a873fe74c48e48fa829b94847',
  'app/api/admin/appointments/[appointmentId]/acknowledgment/file/route.ts': 'e46cd775590bcbb236ae0bb13f0e74bab030ba1ebdb28d9749811715d9a261ef',
  'app/api/admin/appointments/[appointmentId]/acknowledgment/route.ts': 'e46cd775590bcbb236ae0bb13f0e74bab030ba1ebdb28d9749811715d9a261ef',
  'app/api/doctor/signing-profile/route.ts': '2a91db2d0769fc09ce61cefe727cf2f443fd38ab7f0df1e1d6f1a4c78d96025f',
  'app/api/documents/prescription/[documentId]/file/route.ts': '5393bbab074cec8a776a6add7e0c556b1ebf1ff5e257c380e6c67f7dd04524ae',
  'app/api/documents/prescription/[documentId]/route.ts': '5393bbab074cec8a776a6add7e0c556b1ebf1ff5e257c380e6c67f7dd04524ae',
  'app/api/patient/appointments/[appointmentId]/acknowledgment/file/route.ts': 'e46cd775590bcbb236ae0bb13f0e74bab030ba1ebdb28d9749811715d9a261ef',
  'app/api/patient/appointments/[appointmentId]/acknowledgment/route.ts': 'e46cd775590bcbb236ae0bb13f0e74bab030ba1ebdb28d9749811715d9a261ef',
  'app/api/patient/appointments/[appointmentId]/receipt/route.ts': 'e46cd775590bcbb236ae0bb13f0e74bab030ba1ebdb28d9749811715d9a261ef',
  'app/api/patient/appointments/[appointmentId]/receipt/file/route.ts': 'e46cd775590bcbb236ae0bb13f0e74bab030ba1ebdb28d9749811715d9a261ef',
  'lib/eda/acknowledgment-bff.ts': '7911ce0ea7560a9acff86a6dd0e2e67a0c614cf6ee25ce7805c4d0692c43e177',
  'proxy.ts': '34d72e251c3133dd512b336493453a4ee7c7aabeb71edb50f17f5dad842058c5',
  'tests/eda-ingress-policy.test.ts': '76e048956f619a7903ef986cf8773efac21e5219b8709d076235c0f4af88b691',
  'app/api/admin/analytics/batches/current/route.ts': '8ed67fd1777a6d676558ccfa189c25d050b878b4e655a0970fa7aed57b8bd976',
  'app/api/admin/analytics/batches/refresh/route.ts': '7bea4132b7d1e9a34eb6793114843f740a8796b788f4b2b9f3362c7ba729ae71',
  'app/api/admin/analytics/dashboard/route.ts': '201047ca288855317cd6f8edfca3aea09c1252d5df1450b6ca36aa9c27962062',
  'app/api/admin/concerns/[concernId]/route.ts': '30f6eb108281385a98649215f9406b81bacc99cce85c112ac8582d5de2e44a23',
  'app/api/admin/concerns/route.ts': '668f696b3acc07f886fb4a529d1320f126cfaec07bc68b9a8feb1ab29bd8f2b8',
  'app/api/admin/consent/route.ts': '2b794449aecdd21865684e890b9add1e5b196c46a31f81b5ac842aabb2fb33e2',
  'app/api/admin/dashboard/route.ts': '2b794449aecdd21865684e890b9add1e5b196c46a31f81b5ac842aabb2fb33e2',
  'app/api/admin/doctors/[authId]/credentials/route.ts': 'ed6438d29984873883ca3f7b006ce5bca68b3a421cc39df94629f940f2953a21',
  'app/api/admin/doctors/route.ts': '538eaa8ac7fb6d4d53ed653bfc06844d6131794247d32845c8bbddcd6c9a93d3',
  'app/api/admin/membership/route.ts': 'fd135765f187852cfb04b81661e69b6b49fd14b433a9d7209779593d5fd63a1b',
  'app/api/admin/messaging/conversations/[conversationId]/hold/route.ts': 'd7733f9989bff43c1188db02c8c83592be328520a051378c2dc8798c0b40a976',
  'app/api/admin/messaging/conversations/route.ts': '5596709f083a60e1279856ba2d9695775e5fd31ab3cf63736b5862b306dcdb66',
  'app/api/admin/route.ts': 'c15c73afb1b44fdd46d96a2c0380f268d15ebd56119c97c6982343dec84e1782',
  'app/api/admin/users/route.ts': 'fea7e42b9b8642cfb4b9500ad1f090f064c848590309d417975caea9a14bea4f',
  'app/api/appointments/[appointmentId]/complete/route.ts': '77e224e1b5f3493115b46d76b98bef327b42ca92e60fd8af73d07cbd6c76ea09',
  'app/api/appointments/[appointmentId]/concerns/route.ts': 'c9a3f2e09aed9310dabc01f3edc94b97be29e10c054c2f0a9e8140608301e19d',
  'app/api/appointments/[appointmentId]/feedback/route.ts': '8ec60f817fd7b204124ce1a7d6f2e989fe914f84a29a5c1e0603a768e2b6368a',
  'app/api/appointments/[appointmentId]/messages/read/route.ts': '050e1a07fbb2ff49b5deafedcafcb582e85e72ecbcf60e664afa535624435d53',
  'app/api/appointments/[appointmentId]/messages/route.ts': '8d2ccc0566a3517726c8081da359b65434ce946d260b49092b2bcc2d949751b7',
  'app/api/appointments/[appointmentId]/messages/stream/route.ts': 'daa2995b586a69b734f9acc0c48feb43aa1fc892a1c0becfee9a00399339846a',
  'app/api/auth/consent/route.ts': '17fed91b72ec50594b3e3541f86db58266d0e2d43dc7302f16e800dd595b9de6',
  'app/api/auth/google/url/route.ts': '917968f13f9a262a5d28a402a71df86e2cdcd4ed957f6b4a6e990524b0ede8b0',
  'app/api/auth/login/resend/route.ts': '4c077d838874ea152c83e59927aef14248b38c4524efbbd7151acefbfd4242cd',
  'app/api/auth/login/route.ts': 'db366d0fe82e01cd8c5297f3df4f24b34abf2c65cb411b6a220e182485b62342',
  'app/api/auth/logout/route.ts': '188ba4721122ac19f2621bb0f2603c46a343e960e3f64156f106a419cc3f0838',
  'app/api/auth/me/password/route.ts': 'f9cb254895ae80c2adb4afd469f5617b69f57287b38b0b5fec0daf217b200ec5',
  'app/api/auth/me/profile-picture/route.ts': '48ae52ddbff896023428b1390ebb91e63888b4cb6b50bdd1a319ab35c2350dc3',
  'app/api/auth/me/route.ts': 'd51e7b3b0f899ce09846c13152c456c79a4ece77eb703e752e8ab3362857d491',
  'app/api/auth/password/change/route.ts': '2de882b770dadb6da160b3c94bda77beb7cf3f62f57a69b7b4e4ffd4b1273849',
  'app/api/auth/password/forgot/route.ts': '9c3fd84e8dc8e0734377d798ccd0114891edaa582fa1a7559baeb8edbc3b8e22',
  'app/api/auth/password/reset/route.ts': 'fb5b5b6f29b0c5fde2d9aafd1a2046dcf6493c6f71e26c293a133e94b19f699e',
  'app/api/auth/refresh/route.ts': '7d4f047800a0872cb392973fa3cf3afbefa73def6e1b130a533f20c02233b5af',
  'app/api/auth/register/route.ts': '9b0a3f27fb3291b6e70cb831073931131face4043fd7712f810abaa4b6432d9c',
  'app/api/auth/session/route.ts': '90bee94bd91dea15f6c2076828f85de2316fb2406213c116e6423497f2a5bc0b',
  'app/api/auth/sso/callback/route.ts': 'b0dc64e7c4dbebd93bb9b20c595c9e1c502e235ae288ca8e3cc15fe60bd5e382',
  'app/api/auth/verify-2fa/route.ts': 'b76abd03605ef45a88293226c61008dfe00100437715269ad067b7333708d588',
  'app/api/auth/verify/resend/route.ts': '689fc212070eedff2f5329ae22630276f72e521076dd23282a72c07275b992a5',
  'app/api/auth/verify/route.ts': '2561cedabe6e5db984263d7ab81a15238bcbe54e9b946e2d48050a6e19fe27a9',
  'app/api/doctor/appointment-requests/[appointmentId]/approve/route.ts': '77e224e1b5f3493115b46d76b98bef327b42ca92e60fd8af73d07cbd6c76ea09',
  'app/api/doctor/appointment-requests/[appointmentId]/reject/route.ts': '77e224e1b5f3493115b46d76b98bef327b42ca92e60fd8af73d07cbd6c76ea09',
  'app/api/doctor/appointment-requests/route.ts': '62310fa9c2d8e19957698f861d7e2902c2edfaed3bf527d1b4f88f5ca08b25c1',
  'app/api/doctor/appointment-requests/stream/route.ts': '68a983a10b980e1b01be89350e5c1556d904a5675c1d60e8864686f9e09f3eb2',
  'app/api/doctor/appointments/[appointmentId]/cancel/route.ts': '77e224e1b5f3493115b46d76b98bef327b42ca92e60fd8af73d07cbd6c76ea09',
  'app/api/doctor/appointments/[appointmentId]/follow-up/route.ts': 'b504da935eb6c7ff53a9575733edb1c1adfc7564ed8bc260a53eeb6d51d7392a',
  'app/api/doctor/appointments/[appointmentId]/medical-certificates/route.ts': '0d3a71e60337f6607b678adba8bd3b858c814d006729a71cd25f8b2108f456d3',
  'app/api/doctor/appointments/[appointmentId]/prescriptions/route.ts': '0d3a71e60337f6607b678adba8bd3b858c814d006729a71cd25f8b2108f456d3',
  'app/api/doctor/appointments/[appointmentId]/reschedule/route.ts': '77e224e1b5f3493115b46d76b98bef327b42ca92e60fd8af73d07cbd6c76ea09',
  'app/api/doctor/appointments/[appointmentId]/vitals/route.ts': '3d9898fcc4e4dc0a7ed682b79af838e483febdf25902e36c4223c91ebc921507',
  'app/api/doctor/appointments/route.ts': '62310fa9c2d8e19957698f861d7e2902c2edfaed3bf527d1b4f88f5ca08b25c1',
  'app/api/doctor/dashboard/route.ts': '1acc7d6b518b3e2801755e6d7eae68b700d2bba38f9835bc600525d8a65c5a28',
  'app/api/doctor/date-blocks/[blockId]/route.ts': '999fa468815b3281ac8a5e9ac27bfd41c611100d8334039620091288cc0aa627',
  'app/api/doctor/date-blocks/route.ts': '9c1a688d9237d21063a3998fac4c82a8b2c8be7ba2bbedc453662c3e25a68ef1',
  'app/api/doctor/google-meet/callback/route.ts': '35ef5cf2bde011eb56c7728fcc9083a1fd0a44f53c159e47079d7f3b2a9e048b',
  'app/api/doctor/google-meet/generate/route.ts': '3b3e6bc8387ade9d897af9ac6f283a1a458a2ffc87d0b1a925d6af19ac8e4fab',
  'app/api/doctor/google-meet/route.ts': '1b4050741803cf5de42e67223183429332b95a8d42b2411db9a91d0826342743',
  'app/api/doctor/google-meet/start/route.ts': '3b3e6bc8387ade9d897af9ac6f283a1a458a2ffc87d0b1a925d6af19ac8e4fab',
  'app/api/doctor/onboarding/route.ts': '25a7cc2305d9f8ae4c98fee3aea3f7861431a916c88e0c136edd8bc3b8fa180c',
  'app/api/doctor/patients/[patientId]/opqrst/route.ts': 'a6c3e7e7a6c759e0a4aa4af80cc9f0a0c83307875807800568036c9488f7e30f',
  'app/api/doctor/patients/[patientId]/record/route.ts': 'd900897a1c4e6b5fbb4acd0894a20d74c75f692bb632e02a1e07df7a999b503f',
  'app/api/doctor/patients/[patientId]/snapshot/route.ts': 'd1b48a6cd90873d4b0f80937b53c574d353e07838aa74411377973f6e57f1463',
  'app/api/doctor/patients/route.ts': '70b63e78117acacfb4accb12c8c1db5e40793309887f06a8eac04d38947972d4',
  'app/api/doctor/payment-qr/[qrId]/file/route.ts': '1651f810e1d06e79178f87d2a3b26e9f1177708c050a32b1761ba72d5a58f49f',
  'app/api/doctor/payment-qr/[qrId]/route.ts': '6dd2b5f8d9b292c1bd9f0a2de8fa37898143e28f3747ae09d94d5b5ffcb1418c',
  'app/api/doctor/payment-qr/operations/[operationId]/route.ts': '1651f810e1d06e79178f87d2a3b26e9f1177708c050a32b1761ba72d5a58f49f',
  'app/api/doctor/payment-qr/route.ts': '3a2b96df5aedaefa86a316211de40cdd15d41a314b0ce462380cca9f93c512cb',
  'app/api/doctor/profile/onboarding/route.ts': '399bb97ec3b2d15c11d9d1b42ef4e927668ec457070814d121f9e91ee92a800f',
  'app/api/doctor/profile/picture/route.ts': '9dcbfb06ebbad4ebb7a909aae8393f615e27a48ad9a0e45f6c5df14bd0438e61',
  'app/api/doctor/profile/route.ts': '7f7791c81ec5b78556308118962f0c6c31e86edcf9fea1e51a93401d9bb53b85',
  'app/api/doctor/records/files/[assetId]/file/route.ts': '85de8ad4464a7776ff319f71eaa3a8540c4c471a1c0c61076263674ed3dd633c',
  'app/api/doctor/records/operations/[operationId]/route.ts': 'c8b8003bde8ed6c87373b7ffabab89db6fbe4673d79118d1b01fe25c607a4fd7',
  'app/api/doctor/route.ts': '8ae07d5803a150f8332ee8075a210778f7e2b3a25f64df8964c8ab167e477bd1',
  'app/api/doctor/schedule/[slotId]/route.ts': 'e6d4e3b55cd88af92749d93e388a99045bcdca9cf0a174996b853b628cf6140f',
  'app/api/doctor/schedule/route.ts': '9c1a688d9237d21063a3998fac4c82a8b2c8be7ba2bbedc453662c3e25a68ef1',
  'app/api/internal/analytics/v1/pre-consultations/route.ts': 'c905931774057925d54f2d80cfefef5b3b9afdd07a795e424c7f8a807ed0c52e',
  'app/api/internal/appointments/auto-complete/route.ts': 'ec185028f49b27febbd5dbdb4c673907e77d202bd42d65b960aefc2053d343de',
  'app/api/messages/conversations/route.ts': '15936436b0b3446416a1e4c6f6989826b0165fc3ac8e20f9f3e237a6fb0e46a1',
  'app/api/patient/appointments/[appointmentId]/accept-reschedule/route.ts': '77e224e1b5f3493115b46d76b98bef327b42ca92e60fd8af73d07cbd6c76ea09',
  'app/api/patient/appointments/[appointmentId]/cancel/route.ts': '77e224e1b5f3493115b46d76b98bef327b42ca92e60fd8af73d07cbd6c76ea09',
  'app/api/patient/appointments/[appointmentId]/decline-reschedule/route.ts': '77e224e1b5f3493115b46d76b98bef327b42ca92e60fd8af73d07cbd6c76ea09',
  'app/api/patient/appointments/[appointmentId]/payment/route.ts': 'b516b950696f54d62381ed0fdfdfddc54427e264b1785bf26ac2d7016185a526',
  'app/api/patient/appointments/[appointmentId]/reschedule/route.ts': '77e224e1b5f3493115b46d76b98bef327b42ca92e60fd8af73d07cbd6c76ea09',
  'app/api/patient/appointments/[appointmentId]/vitals/route.ts': '792cfbfcf793bed9cee4f68b4308fa65946c0dc08edab78f2e851c67f171a162',
  'app/api/patient/appointments/route.ts': '9c1a688d9237d21063a3998fac4c82a8b2c8be7ba2bbedc453662c3e25a68ef1',
  'app/api/patient/dashboard/route.ts': '2b794449aecdd21865684e890b9add1e5b196c46a31f81b5ac842aabb2fb33e2',
  'app/api/patient/doctors/[doctorId]/availability/route.ts': '94b253ca9f5d600e2c6f6402ea85ad3d8953050d72cf13ff5f5acecce93d00a6',
  'app/api/patient/doctors/route.ts': '62310fa9c2d8e19957698f861d7e2902c2edfaed3bf527d1b4f88f5ca08b25c1',
  'app/api/patient/documents/[documentType]/[documentId]/file/route.ts': '286bcfa82acadbbfaa1b6bfb428586b944842e84602adfeebc39922ebe9fd5aa',
  'app/api/patient/documents/route.ts': '70b63e78117acacfb4accb12c8c1db5e40793309887f06a8eac04d38947972d4',
  'app/api/patient/ehr-access/end-session/route.ts': '792cfbfcf793bed9cee4f68b4308fa65946c0dc08edab78f2e851c67f171a162',
  'app/api/patient/ehr-access/face-capture-sessions/[sessionId]/complete/route.ts': '792cfbfcf793bed9cee4f68b4308fa65946c0dc08edab78f2e851c67f171a162',
  'app/api/patient/ehr-access/face-capture-sessions/route.ts': '792cfbfcf793bed9cee4f68b4308fa65946c0dc08edab78f2e851c67f171a162',
  'app/api/patient/ehr-access/session/route.ts': '221de37598f33105b35b3fc22a75014a7e98364b66bdad5ba4a9777ff2f4ce76',
  'app/api/patient/ehr-record-notice/route.ts': '5e70d6c57791b9d92941ad5f725391b7318f3e51df3cfa12fee88bc950325873',
  'app/api/patient/files/[recordId]/file/route.ts': '286bcfa82acadbbfaa1b6bfb428586b944842e84602adfeebc39922ebe9fd5aa',
  'app/api/patient/files/route.ts': '41f32e2993c23fead0a78700816755935ac496bc7dc0818b502941478705bdc0',
  'app/api/patient/health-records/[section]/route.ts': '585ff3bbb62b0efbc1b44f0f0b94484251c2f0c0185d81f92ea7892a5106cfda',
  'app/api/patient/health-records/catalogs/[catalog]/route.ts': 'c2ad79dc0ccef3275e1fdcece33a7b2e653629fe13ae0b9a3abd1b7c6a755f4a',
  'app/api/patient/health-records/route.ts': '70b63e78117acacfb4accb12c8c1db5e40793309887f06a8eac04d38947972d4',
  'app/api/patient/profile/onboarding/route.ts': 'bf6aedc45b5ca55970fd6a1bf54bf2c1c9bfb2776d5cf8ad67465affdc4403c4',
  'app/api/patient/profile/registration/route.ts': '63421110a0afff6de6e543b4eb14fa8ec189e89a1137a1752d95a47989466c36',
  'app/api/patient/profile/route.ts': 'b677da348574b0f59c1856d16a00e31475aa0acbe3227b0e01fc47b0c1859866',
  'app/api/patient/records/operations/[operationId]/route.ts': 'c8b8003bde8ed6c87373b7ffabab89db6fbe4673d79118d1b01fe25c607a4fd7',
  'app/api/patient/records/route.ts': '41f32e2993c23fead0a78700816755935ac496bc7dc0818b502941478705bdc0',
  'app/api/patient/route.ts': '52542d88224189b2dea83c7e1a291c03ba5933570e55c8387a889cf00fef1a15',
  'app/api/ph-address/route.ts': 'ad7774cfb49fe2391c59a7ece04fc917caf299de9ed601c01d693a317b86f009',
  'app/api/test-support/e2e/credentials/consume/route.ts': 'a45e7baf73b2466288558148ce6aa1d45c11063db7bce262d4df490511594ca2',
  'app/api/trace/departments/route.ts': 'e3580d396e163a1d515fe2915a4e09cc47734915b79bb00435fca247590a256a',
  'app/integrations/v1/appointments/route.ts': 'abdbd0d72647c50059fcb1f1678286bb7636048492be93715e490a19a86b7175',
  'app/integrations/v1/doctors/route.ts': 'd11076efaba62e7ebc23ed11bc4f9718bb6ef6960c49bdf536447203306b71ac',
  'app/integrations/v1/medical-certificates/route.ts': '8c4da06509127994e10d02035a90b64727f3c470f5699bff1b963f3e394147f0',
  'app/integrations/v1/patient/appointments/route.ts': 'e3dd75935c66d90bc07d04d94bd393d387f97e89d80210a589ecd15a17efd6f9',
  'app/integrations/v1/patient/bootstrap/route.ts': 'b414996a9d2d6ce72aba99e3c0a68d3b2107e4c630561b12a372cefbfd799d27',
  'app/integrations/v1/patients/route.ts': 'd58b8aa4a31c090024f92bfda5eb74360e50877df97d84319eb0a46b816628bb',
  'app/integrations/v1/prescriptions/route.ts': '2c1bcd6627113ac217b81a002248ffe69e0ce82629a91c85840b1c4b057d9219',
  'app/internal/users/[user_id]/roles/route.ts': '1ec836806535d438ba3068da48ed42327adff1ff3ea13302a54afa30418fa935',
  'lib/admin-management.ts': 'c00eae44dc4bfbbf6f8d1ddc1c91f139ce06634169b8801300b263cf966b7da8',
  'lib/allergies.ts': '90c0767d3818cc6dea00d19dd374b35b40f08aae2421f38c88553c0d49e13ff1',
  'lib/appointment-action-state.ts': '1d2f16ee7291945b1d889cae721dbd271ef9beea2f2274c9e57a960963c051c4',
  'lib/appointment-lifecycle.ts': '083c9a2adaa26c9228df10312aa977737107bf709991fa25904c2d137e968fd3',
  'lib/appointment-serializer.ts': '36185f7f64293d5c55ddfc30c43d0cf1ae30e5a39927f4a3deceb168c2a09f7a',
  'lib/auth-error-response.ts': 'e0aa15e80079cbf066cb4926636a7f322c2c8c8cb9a722ff1c4254ccba0547d9',
  'lib/auth-errors.ts': '90e5ea727d415ea7d22cf2f3e00a9022ad179ef7187518d1e483fc0171b3de1c',
  'lib/auth-profile-format.ts': '7b747465ce29a41dabd9cfb06927e90a1eeca55c66d8f9fe1ec28510d0a6f27d',
  'lib/auth-profiles.ts': '39dbeb5e931ada0f1b020e2785a0694b0f4d8e742fea073bf1d537bd05c922d8',
  'lib/auth.ts': '28d67d8d18b3fff7feb60e514490540a8d2ce4a1eb6215ad0892260de7387fcc',
  'lib/client-session.ts': 'd96c92b35622e24fb1695feac72c37b238fdbff4bcc9f85402c94ebd62f870b2',
  'lib/cn.ts': 'e05155c088aebc65066f00d1d3bcf556509d157e15c62c99ba391e58b28692e6',
  'lib/cookies.ts': 'ca53e11a9b83c462fecd2ee4eae8d2a4d41edccbde507f96af689645d9e9e359',
  'lib/date-block-matching.ts': '284b1f3d2d6bbd5c11029ad1374321365a958be35d175d8de1328e42b8111f3b',
  'lib/doctor-date-blocks.ts': '43dcc61c355369720e333f723c7a389c019d5af84cfebe7c386de893033f57a2',
  'lib/doctor-record-snapshot.ts': '2ba93c05d22b00b4e7738d97b10156156a7761c9076184642efd994fca66144e',
  'lib/document-records.ts': 'ff94579da0c31e404de591f0648b509129b519a1cd47a05c87a727d520c28e2a',
  'lib/e2e-test-support.ts': 'b88ec8a7e3f6f5e9c7ac42219c116a9fb9e722b3c6515fc80e5dee1f49fa09d9',
  'lib/eda/appointment-bff.ts': 'f58a6a5f26302c303e7c4ee78be54547d940e3529e9bb69785d5a3b9d04d6731',
  'lib/eda/appointment-compatibility.ts': '43cf8b3fcd7c9cf30c8743f3dd832082e8402a4ef029deb6e70316758d03d83b',
  'lib/eda/appointment-extras-bff.ts': '273b95acec463155adf255144a1a4bbb78f805e4ce368d26d2fe6d4a2f0ac5ab',
  'lib/eda/appointment-paths.ts': 'df64efe04da65905c7b8515fceb4cdc1696a9bb3d18cab44cd8e0630370d3133',
  'lib/eda/appointment-read-bff.ts': '74944807f6774332fbc32e0c8d894b799a1043a21290bf6ec0029491827d3a46',
  'lib/eda/appointment-read-dto.ts': '9dddea3cf3e96d4e93b2dbbd393926cada6b7e6504447d151eb0a2e9015b618b',
  'lib/eda/candidate.ts': '94f79ef985d6ff3301f3c902871b912d77229039bcbcc8d8ea56c7625b649115',
  'lib/eda/completion-bff.ts': '77df5538e99fbe17289781c66447877c1cabfb97e996f56261d0735f07aa3da9',
  'lib/eda/completion-consent-list.ts': '7dad713da1ae78a1d6efeaf2ea8722ef9ce4c8443db4e3201e61382185996175',
  'lib/eda/completion-dto.ts': 'fcee70559f8ab754f6f63b9b68cd3813f655b84b15ef092f79d2b62addd81e24',
  'lib/eda/completion-export.ts': '86253ac46aff7904b418b578799025eb6055e7cc3b5a6cac71518f1c49ac9fad',
  'lib/eda/completion-notifications.ts': 'f7b9410148be4a190bc81bf1a8a91adb1f7a07497ab13407e606453d1d1e2de3',
  'lib/eda/completion-paths.ts': '94d3467255df128679e935d5abd8b03c9b332cb0a37e92ef63ecaaa584039a2d',
  'lib/eda/completion-route-policy.ts': '29e75c1d0008fedeedd26c01f30816095997cb37a86384fba4255cecc5a32719',
  'lib/eda/messaging-bff.ts': '89a4bc22aea9739559ad77b5e875652df07c33ecbcbb919d843d0941077c5e72',
  'lib/eda/messaging-dto.ts': '387ccabe55d89d3963bf91a236f64458cb3a725cf47acee985f23341ec7e0141',
  'lib/eda/messaging-paths.ts': 'fe05a11e7bba49d789b143dc017f6a03ffedc986acc7a79f6f8e8ffb8f93dd52',
  'lib/eda/messaging-route-policy.ts': 'f8fe5c61d6c5f7105e0fe9241816258bc5a63fb27ef37708831e7cef332b5e94',
  'lib/eda/messaging.ts': '7c1ab289d88e0548965842dee4681b18eb6811afa30e3a5805e826fcddb3c722',
  'app/api/webhooks/paymongo/route.ts': '5fafa793573492d260e044bd08538aa6319b0a14c99ab97ef88f6876af62e6df',
  'tests/paymongo-webhook.test.ts': '34a99551283f302c713ba57ab2b16ddda5d0b82011a4496e854950e7a5d2cb7a',
  'lib/eda/mode-policy.ts': '0303d7fd50c309b236220bb14db8b47fdcc5e2c383c24fc78c916c2e932ad0b3',
  'lib/eda/patient-onboarding.ts': '6190801312b8dec98df7d0d16a7bb82d75c5d61cb036813fec24903edd53bd6a',
  'lib/eda/patient-record-notice.ts': '966b336c56669936b94c6470a6598802335f0509f562e2373142f841a97db35c',
  'lib/eda/patient-workflow.ts': 'ffadb0ecc431218e350da44bb064c3e2c8f499150d790970e47bd1b15aea3437',
  'lib/eda/payment-bff.ts': '370dc6a9c0b25374168c6e5b0982c3a8559ad37f5f16234451b3cec3959ba8d8',
  'lib/eda/payment-dto.ts': 'c355a85140986e2a8fd1dea9bd661faed753a57139d8be12d40688e750b192b8',
  'lib/payment-checkout-url.ts': 'b2e644bda5a04fc676050a8663e413c03470f067e06162e67cadc4a251c30370',
  'lib/eda/payment.ts': 'f108996aaaaef9917b8ae6cc687110f73b3e72e3b7823b0625cff647718fa0d0',
  'lib/eda/portal-doctor-provision-bff.ts': '6df5fc7d2edcd352afc0ee4a2b83e33a3d1e44b2142b0be6f04847d380ac0a52',
  'lib/eda/portal-integrations-bff.ts': 'ff51b7ebe5e6acc3dca8c17b04cd2a2ad08964ee1200edbfddeb9bf4ea45e7b0',
  'lib/eda/portal-integrations-paths.ts': '9834b51150d903c8a159aba811b80fee23af252118ad7a93e2833d8669bb391b',
  'lib/eda/portal-integrations-route-policy.ts': '06fc03af6b23eae65c85848b971a5c9c4b50b6040ce1d52de9f52d4fbaf1a8da',
  'lib/eda/profile-dto.ts': '60804fedd58c4a71563c314ae4836fe41826f77dcd42aa94734c9960690c8468',
  'lib/eda/profile-mutations.ts': '1a65377a858274285c397b8f0bc10ec34e6f1a029becd5f52e288b1e723bd58f',
  'lib/eda/profile-paths.ts': '2c12095977c5250ebc9bd20248c1c481201c28e79b410f5a9ec8776bfb1a01d4',
  'lib/eda/profile-qr-bff.ts': '747fd3ba19c1a4f4a9f30a706d6680226bf11dc99419f03a91d586f4fafff422',
  'lib/eda/profile-qr-paths.ts': '7be7aa43b0faa6845459f386f2ed701eb72263734e586f74c76f6f1d067ff67c',
  'lib/eda/profile-qr-transport.ts': '7ebc4662fc1795cc8dbfa51e742daf2bcebc7f0fc33f0d5fd71e7c100c4f9ba5',
  'lib/eda/profile-qr-upload.ts': '5af7ab231a9d1561643825e7a243935a83c406e395b298fb77bcbbc79721d2b4',
  'lib/eda/profile-registration.ts': '07ca27c21521d8a57ea3937d1081688e5719d82be92ab678d2d5b0afccde69f3',
  'lib/eda/profile.ts': '675dcb211b0e8c66e1198719ee86d57d467ec3d8eb5168dcc3bfb40b8e59a398',
  'lib/eda/public-registration.ts': '7edf5c637ab3916e182693b9fd7b02e4173c61b775a36fb62bd5524e3d64ce6b',
  'lib/eda/records-bff.ts': '27e1b91bbe7ef6753f3951badcf97467a15924ad74b5e356365d8e9390ecf687',
  'lib/eda/records-composition.ts': '2bf387e73341822eecebe50e3860a4461a0d28f52054708b6114888f090679fa',
  'lib/eda/records-dto.ts': 'a3bb99ac73bd619682d4bb127bef7af8cea1f1c5fb3480761cfad9c36394d060',
  'lib/eda/records-pages.ts': '97ad756447f5c71df7997cf1686629590f84c786ebe2e333fe1ced0d792c4cf5',
  'lib/eda/records-paths.ts': '561a85922a18c758ec6ce1ef30a37a5329e8b6804a5f6af5b31817e4366f3a69',
  'lib/eda/records-upload.ts': '9d5b67bb5407ffe2a96fd36a27b724147ea57176586ee94796adc1a7af34cbac',
  'lib/eda/records.ts': '26da670d769ba6d5c77d52958d04bfe71e5123aac7c476a72b473e89db8d3204',
  'lib/eda/request-body.ts': '7a78782d69c435e689b110eee50541ed73795c6bfcdb2aaa43ca6da10c71b0d5',
  'lib/eda/stream-bff.ts': 'dccd3252c81cd1ec177d8e6708810f682f32ee45043fda94d6164b88b28cd834',
  'lib/eda/stream-transport.ts': 'ada0197f643603eb27a9659728a2629b0301ea96e81477afa5b737730037fd5d',
  'lib/eda/transport.ts': 'dac5bd60beab7054b1000c0f40b69916bde1bb5c4221be266953c4c2b7edfcf4',
  'app/api/internal/vital/readiness/route.ts': 'c066a613626e5f1c1823000e40b0349099478f841d593ae571a28fc47fc31a81',
  'tests/eda-readiness.test.ts': 'a37c0db033d0143465be8faf2472406e4a4ed75cb86000c6947ee1591cb2c16a',
  'lib/eda/video-cookie.ts': 'eb9a0292fa6fc35c3fd1a70a8f12d9cb54a5d2f7eed15b4834b8adf8e92e5936',
  'lib/eda/video-bff.ts': '14f59d92824b23e42e6d5783396c0e197d993be776a7bbe460c29b8dacee5882',
  'lib/eda/video-dto.ts': 'fe28111406ccb0867fb25f4a259c664ad4fe9d2334423ad36f7663193a437934',
  'lib/eda/video-paths.ts': 'f2f77f9361e32380196ae336d818ca19572ba599f04095e89bef5e73873cf5ff',
  'lib/eda/video.ts': 'e8239e4f2de13699a852830208df5c92b6a891fdbebc28589eeda985c9c4728f',
  'lib/retired-clinical-feature.ts': '33f5e97663e166c36d0675e26572bac74d9de133e0d101a4270a6e3d0832932f',
  'lib/ehr-integration.ts': '42653855fc0680810d0e7db09338f615de7a51bb586a937b69bc9bc06b333231',
  'lib/env.ts': '14f94a1cd0702ae7607c2a8de43838cfee0f57d667ee615c7b5e4015c9a0f704',
  'lib/errors.ts': 'b89828690a815aba541720698f36237b11386e67b3a8c4a448df3d1660d4abd0',
  'lib/form-validation.ts': '9f7ae3115b8c8d8f2fd5d9920eb57fe434c967f3993813bb26d5ba9a1e3469c5',
  'lib/gateway-actor.ts': '620521eeac45bd4b96ed0512b214bf46dc730d83aac4258a10fad6041c651cbe',
  'lib/gateway.ts': '36111f5a9ec9442f9521719085d92c854feb98ad98658d781ef2d9b29187acef',
  'lib/integration-api.ts': '28c82016ae6464c923b682d988fc8275f84deb8445ed8cd98c37daed5838f679',
  'lib/internal-auth.ts': '246c4562bd5d4ddf35b2366f49c5124b01781d8ebd81e8b91f21bcc0fa1a73aa',
  'lib/jwt.ts': 'acb2d4cb6353e2468244997729abe9d838e6677023ce9cc0a0509cfe2bd394d7',
  'lib/meeting-links.ts': 'e39d6c6ab7f3072022ff2578dd6cc6a379f414720278c96d6c02efdcf6c4e672',
  'lib/opqrst.ts': 'b96dec300919159a06bfeea6c22c8420ae907c10153d703789591352234eb4bc',
  'lib/password-policy.ts': '49bbe4b4ee4515747b42d0791625efbb669fe8930d5d53ebf38bd97558242142',
  'lib/patient-appointment-projection.ts': 'adafeb8575f52bca3425ebf33a077a4dcd39dde7d14d347c176c07877d9f5628',
  'lib/patient-booking.ts': '05757183a811861c777eb4dc05a1c110cf251c6f09020333a7cdd313fd770f70',
  'lib/patient-file-open.ts': 'b25a3380d617d5152777af1df4ca2d79d6e1fa6ef9d1b93892ca7f44c77b34fe',
  'lib/ph-address.ts': '62d896dcfc81323f9f03aade96b908103504c1a39bf8d7e245e4089c35f0b9dd',
  'lib/profile-operation.ts': '6c0191f1023ba0cddda195bcbae6d9738a2c40da68656e4fb78c5c701e868158',
  'lib/reschedule-usage.ts': '584ec7c08356947ba226d7104a479b4abdf8ac88c3ec104fdd929e02f369dc4b',
  'lib/route-access.ts': 'ef5e8cd9f54f117214c5adfa08a7ad03753eba957efd781e20f35ea2df738c96',
  'lib/schedule-format.ts': '7dd0decb52f27260ebd1b2d8cf1fd599213f4e831f16f30fd36786f21dde9320',
  'lib/server-auth.ts': 'e613c514c8b0309b10ab1deaf9211a0d211e831a49eef5044e341e83caa2e9af',
  'lib/server-logger.ts': '0049707338533fca27a8049054f89f0c345dd48d54c46ae06dede3dd975c4c82',
  'lib/server-rbac.ts': '9ae2feaab1a9ed2e4e8348f287a083bf89751f49fb406e55c60677d366423614',
  'lib/session-response.ts': '264bd257a1aad67c27f211f8f7d7d1cef2782f2dd45d39706ff836a1a21c5143',
  'lib/sso-return.ts': 'e1a12bbd1f0eeb46bfbf9f03c9e1a75b3f01a4bcf5525b24918359264335e537',
  'lib/sso-session.ts': '3d59568747c6a36d8f0fa244a53090be47cea4f0b1c6b9bc1437cb1d623c17c6',
  'lib/trace-departments.ts': 'dfb3ec3f6141a3d7523eeb4af0a523d753a44a332cc15ad57d52ae319b49e8cd',
  'lib/useAuthStore.ts': 'df13c11221360a3eaf70baa3f40150c50813fde91ecd660723ed7e1a5d16b946',
  'tests/admin-management.test.ts': '35618c7f1c28586b85b6d58c90c4bf2ff0675b5dc269de7101129f9f4cbf7074',
  'tests/allergies.test.ts': '7f57fecb3c9f0a3a8d9389ababb33e9ef3b33d3e884b02bbcaf30cfc176038ac',
  'tests/appointment-error-safety.test.ts': '33ed2035dde6ee97fedfe0331b55d4bdfbee0a53d221c2692bd1c2b77b2dea01',
  'tests/appointment-lifecycle.test.ts': '6040ad557734cf52f644b501870d192dcfb9a358b60d6682909673b687454d66',
  'tests/auth-policy.test.ts': '94bfa63ef1a88a89d38704ffb9bf199a18d3141cae0944f790ee325a24c278ec',
  'tests/bff-auth.test.ts': '4cdbeee72c81a075051c57c73a081ed9299c289d566c0bf4f2ccbf54b901774f',
  'tests/cookies.test.ts': '9567dde1197dbc60db88e3d1a5bf5b9d0ffbd6375d0037f6ac5b6705055797af',
  'tests/doctor-date-blocks.test.ts': '4991273d672bb454e2ff719137231b358fbd5a271d1d58d76f2444627abc61fd',
  'tests/doctor-record-snapshot.test.ts': '25eb2b06571fbd9469fdb75ce877b4f52cd592277f05f725fbb3b0c6f40f7f01',
  'tests/eda-appointment-compatibility.test.ts': 'f84418399b94b923055735fc5317b86e0bd06e00f5b4b3eef81e5515ff697026',
  'tests/eda-appointment-reads.test.ts': 'f4cba05c0a25166d6be4b38ef717225bcc6525cd221db476a45588023176f015',
  'tests/eda-appointment.test.ts': '2e92827a36d16fcb68129d68cabef52a41c3d7a1a07810ec330e0f0879927008',
  'tests/eda-completion-aggregates.test.ts': '1c3a55ed763cf52404322c82e64f193e08caffc796f69182cb30d7efb75247ea',
  'tests/eda-completion-qr.test.ts': '02849b3e114d33737274beeaebfac7f75d22e30a35fa6f87e68388f0050abd5b',
  'tests/eda-messaging-bff.test.ts': '943acabed89534203c2638f886062d128fb6fb937212053d2a4a88924ccfea98',
  'tests/eda-payment.test.ts': '1a4217dc62bc5b61c77a7ea31d111cf5e38c1833c0394ac173db332b56062030',
  'tests/eda-portal-integrations.test.ts': 'e08c5851a8a2a76d64fc95b8d2cdeebabbef2455bef5b44aab8e0e4a75d50485',
  'tests/eda-portal-provision.test.ts': '31468e8489e4f76ce7a6a4827d042d03f91050070ba7a78a6cff1897d0d4236e',
  'tests/eda-profile-boundaries.test.ts': '9c1764a4d15b300a31684e09f4ce00fd1ec919f60d53afdc1cae3541f1eadb19',
  'tests/eda-profile-registration.test.ts': '363586ec8db429bcbcb0a86bc42f074c3ecb259d61e1eae1f92dbed9998dc5d5',
  'tests/eda-profile.test.ts': '4947db94d044fc14499a02cacd5da504a547e16f76d9eb17f0729041e2365c9e',
  'tests/eda-public-registration.test.ts': '9337759ae24ce0551a5e0d94987a23923732577924368377e9ab9a9c870783f2',
  'tests/eda-records-pagination.test.ts': '18a990da29ef3ef05cb9c1cc7ae2f846bcd5bc20a827a3c51d8262411d4cd2db',
  'tests/eda-records.test.ts': 'a29c33a7db5edabd50b3d26d8d24f032dd5ba4c98f0c311befea8af965b5658a',
  'tests/eda-remaining-owners.test.ts': 'a65b4d4bf548a8cc80f51e411024ebeb7d0790c2ed9ba1f3d093e4a862e6ad6d',
  'tests/eda-sse.test.ts': '1fb489e045e2b0a4b57bd48071ee92b22a32a421107dd7042036aeedae69c2d2',
  'tests/eda-transport.test.ts': 'cbb59de997a4c0e3195e0715f9f3c4f3e771628cae166becbdf178c02c8785c1',
  'tests/eda-video-appointment.test.ts': '4490560c649636affc88eae724e7f5e9908db7028ada8a5d48e90cc23fe0b0c7',
  'tests/eda-video-transport.test.ts': '2259404aca880daadfc6d48244276c95fb4a526c0653f977a0a463bf56748517',
  'tests/eda-video.test.ts': 'f40eadb13b742a6787ffaa013a0f6e9e06ce49bb870863a690a348fdd2505727',
  'tests/eda-bff-ownership.test.ts': '3981a10d60aaccda56fdb205175d5d9d42b9fe1819edfe0ed8b5ae481502385b',
  'tests/ehr-biometric.test.ts': '9d8c6c46253fa61d32492425e0e48215a8bbe83d182cbc7968f10ffb72459d86',
  'tests/health-records-route.test.ts': '16fc6314dac832a453d6192edbfe9daaeeca4522b3047b3313c15efeba42be0c',
  'tests/helpers/appointment-preparation.ts': '56323a7cdffaaf2a62703683f338d95c3e01ad248f279218869b34c44f1a78ca',
  'tests/integration-api.test.ts': '004b75e8f3217b0bb2a1c05c7b5ce8d2c4f3e81af35fd5b2f69287e2c3f6f64c',
  'tests/meeting-links.test.ts': '0b5a118f46532b4dff09f4c4a13f9ce6c58d4a5e0a44a61ecca874b4c73424f1',
  'tests/messaging-ui-state.test.ts': '8abfb81758b4d3bfaa3a232de4006aef9f27f3d5c6b7a44a005e28062f1c74dc',
  'tests/opqrst.test.ts': '83f76b4829895d7c7123883075997f97758fd9a514c08bcc01ea8aefcebd0475',
  'tests/patient-appointment-projection.test.ts': 'eaa2686e5418d6f3c1f4415da20ad5ab93edd6435204aa1762bc273f41fd40ed',
  'tests/patient-booking.test.ts': '09e994ab12d9400d7cded0fe70d0f0406675b60bba4b40db0e35123ba0cfd187',
  'tests/patient-file-open.test.ts': 'd85ca83ffd7892b84e307ae5e805a258c8b31f56df93824053c9c6ec2b91c629',
  'tests/ph-address.test.ts': 'f8476ae492c7611f07b596a20a6ed9b3b9def79179ea236df29e3f170d3561da',
  'tests/playwright-journey-profile.test.ts': 'f153bc65c948643e75032890d4d908b1ad64e291fce4eb8ea38352c03047cdae',
  'tests/reschedule-usage.test.ts': '3eb634a1f1c17d1b94c692f48a3c3f8f95e323cc0b0d18a90d3c174ecd8909c8',
  'tests/retired-concerns.test.ts': 'ee7d029344e984083635dc0d08e757c79b847129d964560ad42b279603363638',
  'tests/session-navigation.test.ts': 'e6ac9c5cbf8d8e0ff44ee9e6488116d667cbbedbfc8a3b236f9d16cda0b5500d',
  'tests/session-response.test.ts': '054c53a506460d1458715b77a0997abd89a00721ab9e4d200af1f9e978a2e5b9',
  'tests/sso-return.test.ts': 'b0bb2c334290b63f41c443eb8f099e79b563946f51dc0c442319507d3cfd90b2',
  'tests/sso-session.test.ts': '8020847f102990e7fb0c333b8c3799262631dd4cd6472176cc9fbf759fcde73d',
  'lib/eda/slot-batch-bff.ts': '6576b79c3d5505855190377602c63b2f70ee7e1d2d360cb4990e94ff52b73052',
  'tests/portal-consistency.test.ts': '3363f8d48f1260edbde1839ebbbd8ae842d715676b3940a01b5ff415609ef411',
  'app/api/doctor/schedule/preview/route.ts': '89494558bf9de8164084c37d2bd591f93f88fb43545df72f473a1d758745e507',
  'app/api/doctor/schedule/batch/route.ts': '89494558bf9de8164084c37d2bd591f93f88fb43545df72f473a1d758745e507',
  'lib/eda/patient-ratings-bff.ts': 'c83b488278743d25fbabcb8d9f95ab3dc5b947c9af2ecf44426fd88223295d8f',
  'tests/patient-ratings.test.ts': '419d23897814f1ac0f4b435b40a48d94e900de8190a8c5ee5cbcfc2b8f1150bc',
  'app/api/patient/doctors/[doctorId]/ratings/route.ts': '7413b04cec148c62b3c640a38721d1ba573bdcc6a914737ffbf290c047f28b74',
  'app/api/auth/session/status/route.ts': '9bd4a81707142255f5e1664e9e92c88b7db162aea13ef27cf7d993435d35510c',
  'app/api/auth/session/heartbeat/route.ts': 'a872143f5ad4b16f0ec79945f05059abd26677c51e2492ef93915ef3acbe0524',
  'lib/session-activity-bff.ts': '5984fd527e7e534f4f60e98c00ab1624a9346f268a26da7cf151dc27ddd476c9',
  'tests/session-activity.test.ts': 'd87674d04382a47e3ec652d4adb571044b4794dcb2d6534707dc45d037708263',
  'lib/eda/retired-intake-brief.ts': '4b090dd9df002ffe9c8e285430d74dc3fc9378c89f928e366880dabd95079401',
  'lib/eda/doctor-credentials.ts': 'e8f47429ddab6b00041655e791d6df906ab3b632bb9d7538c7b148baef95423c',
  'tests/doctor-credentials.test.ts': '37baa1aa269baf0d474ccde4e995d66e2dd9f5e637f96e6b437c466a2cf391df',
  'app/api/webhooks/maya/route.ts': '79541dce980e3f45f7c590fc49675d20f655e54484b8845748dd8bf6e7a57f1e',
  'lib/maya-webhook.ts': '38100dd0a315b584701dfd2ce6a2096155fa18b42d3f394e3c7f038e25a9efcc',
  'tests/maya-webhook.test.ts': '60b402efd0c37d5009db824900d064932564e05b384b3df0131b6e1b4c6b65da',
});

const families = {
  onboardingPrefill: {owner:'EHR patient self demographics through Web BFF',entry:'lib/eda/onboarding-prefill.ts',dispatch:'onboardingPrefill',files:['lib/auth.ts'],tests:['ehr-lifecycle.test.ts'],
    request:'authenticated patient self only, no query, limited demographics before agreement/onboarding',response:'found/profile allowlist; canUseSavedDetails when required details are present and the Core marker is unlinked or matches the EHR self record; genuine EHR 404 reports no match',statuses:[200,400,401,403,503],deps:['Gateway authenticated EHR patient-self','Services Profile link read'],flags:['VITAL_EDA_ENABLED']},

  patientDispute: {
    owner: 'Services Appointment; TRACE owns case decisions',
    entry: 'lib/eda/dispute-bff.ts', dispatch: 'disputeBff',
    files: ['lib/dispute-contract.ts', 'lib/eda/profile.ts', 'lib/eda/transport.ts'],
    request: 'Owning patient session and appointment UUID; same-origin mutations with typed report, evidence or decision payload',
    response: 'Versioned dispute state or accepted report, evidence or patient response receipt',
    statuses: [200, 202, 400, 401, 403, 404, 409, 413, 503],
    deps: ['Gateway session', 'Services Appointment', 'TRACE dispute workflow'],
    flags: ['VITAL_EDA_ENABLED', 'VITAL_EDA_APPOINTMENT_ENABLED'],
  },
  disputeReview: {
    owner: 'Services Appointment', dispatch: 'requireBffSession',
    files: ['lib/eda/profile.ts', 'lib/eda/transport.ts'],
    request: 'VITAL admin session with signed review scope; Services verifies administrator membership',
    response: 'Bounded follow-up list and aggregate delivery, response and hold counts',
    statuses: [200, 401, 403, 503], deps: ['Gateway session', 'Services Appointment', 'Core Profile'],
    flags: ['VITAL_EDA_ENABLED', 'VITAL_EDA_APPOINTMENT_ENABLED'],
  },
  traceDisputeCallback: {
    owner: 'Services Appointment', dispatch: 'createEdaTransport',
    files: ['lib/eda/transport.ts'],
    request: 'Versioned TRACE snapshot, refund confirmation, or timeout decision relayed by Gateway',
    response: 'Versioned event application or timeout receipt',
    statuses: [200, 400, 403, 404, 409, 413, 503], deps: ['Gateway dispute transport', 'Services Appointment'],
    flags: ['VITAL_EDA_ENABLED', 'VITAL_EDA_APPOINTMENT_ENABLED', 'VITAL_TRACE_DISPUTES_ENABLED'],
  },
  mayaRetired: {owner:'Services Payment',entry:'app/api/webhooks/maya/route.ts',dispatch:null,files:[],tests:['xendit-webhook.test.ts'],request:'Retired Maya callback; no provider calls',response:'410 MAYA_CHECKOUT_RETIRED',statuses:[410],deps:[],flags:[]},
  xenditWebhook: {owner:'Services Payment',entry:'lib/xendit-webhook.ts',dispatch:'receiveXenditWebhook',files:['lib/eda/transport.ts'],tests:['xendit-webhook.test.ts'],request:'Enabled bounded POST; callback token relayed under signed mTLS; Services validates token before durable acceptance',response:'200 after durable inbox acceptance only; authenticated retrieval confirms capture',statuses:[200,400,401,403,404,413,415,422,503],deps:['Xendit Test Mode','Integrations notification inbox'],flags:['VITAL_EDA_ENABLED','VITAL_EDA_PAYMENT_ENABLED','VITAL_XENDIT_WEBHOOK_ENABLED']},
  mayaWebhook: {owner:'Services Payment',entry:'lib/maya-webhook.ts',dispatch:'receiveMayaWebhook',files:['lib/eda/transport.ts'],tests:['maya-webhook.test.ts'],request:'Enabled POST, ingress shared secret, bounded Maya identifiers, signed mTLS service relay',response:'200 only after durable notification inbox; worker retrieves authoritative payment',statuses:[200,400,401,404,413,415,503],deps:['Maya sandbox','Integrations Payment inbox'],flags:['VITAL_EDA_ENABLED','VITAL_EDA_PAYMENT_ENABLED','VITAL_MAYA_WEBHOOK_ENABLED']},
  paymongoWebhook: { owner: 'Services Payment', files: ['lib/eda/transport.ts'], tests: ['paymongo-webhook.test.ts'],
    request: 'PayMongo sandbox signature and raw JSON up to 32 KiB; Web relays via signed mTLS',
    response: 'JSON acknowledgment after verified receipt and durable reconciliation scheduling',
    statuses: [200,400,401,403,404,413,415,503], deps: ['PayMongo sandbox','Integrations Payment reconciliation'],
    flags: ['VITAL_EDA_ENABLED','VITAL_EDA_PAYMENT_ENABLED','VITAL_PAYMONGO_WEBHOOK_ENABLED'] },
  audit: {owner:'BGH Audit through Gateway; Services durable access intents',entry:'lib/eda/audit-bff.ts',dispatch:'targetAudit',
    files:['lib/eda/profile.ts','lib/eda/transport.ts','lib/gateway.ts'],tests:['audit-bff.test.ts'],
    request:'Current VITAL admin membership, fixed system=vital, safe exact filters; export same-origin POST with explicit hospital dates, at most31 days and10000 events',
    response:'Safe metadata-only cursor page or complete formula-protected UTF8 CSV; typed actor name/email enrichment on selected admin pages only; exports remain metadata-only with no raw details or partial exports',
    statuses:[200,400,401,403,409,413,502,503,504],deps:['Gateway session','Core Profile administrator marker','Core durable audit intents','BGH Audit business list'],flags:['VITAL_EDA_ENABLED']},
  intelligence: {owner:'Services Intelligence',entry:'lib/eda/intelligence-bff.ts',dispatch:'targetIntelligence',files:['lib/eda/intelligence-paths.ts','lib/symptom-report.ts'],tests:['intelligence-paths.test.ts','intelligence-departments.test.ts','symptom-report-bff.test.ts'],request:'Role-bound, same-origin, bounded synthetic draft/confirmation; ordinary patient confirmation retired410; admin recognition-only v2 aggregate and CSV reads; assigned-doctor brief endpoints retired410; Gateway session deadline and private signed actor; sandbox synthetic cases only',response:'Session-bound draft, concepts, synthetic analysis job202 or interval-aware recognition-only symptom reporting v2 and cohort-local pattern aggregates; label writes retired410; no diagnostic inference',statuses:[200,202,400,401,403,409,410,503],deps:['Core Intelligence','private NLP','Gateway session status'],flags:['VITAL_AI_ENABLED','VITAL_AI_PATIENT_ENABLED or VITAL_AI_SANDBOX_ENABLED; brief actions independent of AI flags']},
  intakeConfig: {owner:'Web authenticated capability projection',entry:'lib/auth.ts',dispatch:'requireBffSession',files:[],tests:['intelligence-paths.test.ts'],request:'Passive resolved session GET; no draft data',response:'enabled boolean for patient normalization; no-store',statuses:[200,401],deps:['Gateway session'],flags:['VITAL_EDA_ENABLED']},

  revisions: { owner:'Services Appointment',entry:'lib/eda/appointment-revisions-bff.ts',dispatch:'targetAppointmentRevision',
    files:['lib/eda/appointment-revisions-paths.ts','lib/eda/appointment-paths.ts'],tests:['eda-appointment-revisions.test.ts'],
    request:'Role-bound read-only complaint history; correction writes retired410 after owning read; paged admin ratings and bounded calendar commands',
    response:'Read-only versioned complaint/history, retired correction410, rating page or calendar receipt',statuses:[200,400,401,403,409,410,502,503],deps:['Core Appointment','Auth profiles'],flags:['VITAL_EDA_ENABLED','VITAL_EDA_APPOINTMENT_ENABLED']},
  notifications: {owner:'Central Notification',entry:'lib/eda/notification-inbox-bff.ts',dispatch:'targetNotificationInbox',
    files:['lib/eda/notification-inbox.ts'],tests:['eda-appointment-revisions.test.ts'],request:'Recipient-scoped VITAL inbox pagination or same-origin mark-read UUID',
    response:'VITAL-only unread count, persistent read state, server-generated appointment destination',statuses:[200,400,403,404,502,503],deps:['Gateway Notification VITAL inbox'],flags:['VITAL_EDA_ENABLED','VITAL_EDA_APPOINTMENT_ENABLED']},
  bookingAcknowledgment: {owner:'Services Appointment',entry:'lib/eda/booking-acknowledgment-bff.ts',dispatch:'bookingAcknowledgmentBff',
    files:['lib/eda/appointment-paths.ts'],tests:['eda-appointment.test.ts'],
    request:'Authenticated owning patient or assigned doctor; appointment UUID; GET only',
    response:'Booking acknowledgment metadata or hash-verified private PDF bytes',statuses:[200,403,404,409,502,503],
    deps:['Core Appointment booking snapshot','Services PDF fonts and branding'],flags:['VITAL_EDA_ENABLED','VITAL_EDA_APPOINTMENT_ENABLED']},
  acknowledgment: {owner:'Services Payment',entry:'lib/eda/acknowledgment-bff.ts',dispatch:'acknowledgmentBff',
    files:['lib/eda/transport.ts','lib/eda/mode-policy.ts','lib/eda/profile.ts','lib/eda/records-bff.ts'],tests:['eda-payment.test.ts','eda-records.test.ts'],
    request:'GET own-patient receipt or own-patient/authorized admin acknowledgment by appointment UUID; backend rechecks identity',
    response:'confirmed-payment receipt or completion-bound acknowledgment; hash-verified PDF bytes; refund status separate',statuses:[200,409,403,503],
    deps:['Appointment billing authority','Integrations Payment receipts and acknowledgments'],flags:['VITAL_EDA_ENABLED','VITAL_EDA_PAYMENT_ENABLED']},
  patientRatings: {owner:'Services Appointment',entry:'lib/eda/patient-ratings-bff.ts',dispatch:'patientRatingsBff',policy:['lib/eda/appointment-paths.ts','appointmentRoute'],files:['lib/eda/appointment-paths.ts'],tests:['patient-ratings.test.ts'],request:'Authenticated patient GET with doctor UUID, bounded limit and opaque cursor',response:'Anonymous star/date entries and aggregate average/count; no patient or appointment identities',statuses:[200,400,401,403,404,409,502,503],deps:['Core Appointment ratings'],flags:['VITAL_EDA_ENABLED','VITAL_EDA_APPOINTMENT_ENABLED']},
  slotBatch: { owner:'Services Appointment',entry:'lib/eda/slot-batch-bff.ts',dispatch:'slotBatchBff',policy:['lib/eda/appointment-paths.ts','appointmentRoute'],files:['lib/eda/appointment-paths.ts'],tests:['portal-consistency.test.ts'],request:'Doctor-owned same-origin selection and time rows with UUID Idempotency-Key; backend validates limits and care modes',response:'Bounded preview slots and dated conflicts or atomic created slot IDs/count',statuses:[200,400,401,403,409,502,503],deps:['Core Appointment calendar and command journal'],flags:['VITAL_EDA_ENABLED','VITAL_EDA_APPOINTMENT_ENABLED']},
  appointment: { owner: 'Services Appointment', entry: 'lib/eda/appointment-bff.ts', dispatch: 'targetAppointment',
    policy: ['lib/eda/appointment-paths.ts', 'appointmentRoute'],
    files: ['lib/eda/appointment-compatibility.ts', 'lib/eda/appointment-read-bff.ts', 'lib/eda/appointment-read-dto.ts', 'lib/payment-checkout-url.ts'],
    tests: ['eda-appointment.test.ts', 'eda-appointment-reads.test.ts', 'eda-appointment-compatibility.test.ts', 'reschedule-usage.test.ts'],
    request: 'browserAppointmentInput; Idempotency-Key UUID on mutations; same-origin mutations; server command preparation supplies revisions',
    response: 'bounded discovery and doctor appointment pages with cursors, owned appointmentId detail selection, and date-bounded schedule reads; collectAppointmentRead/decodeAppointmentResponse for compatible legacy lists and command DTOs; processing is not completed; meetingAvailability is per appointment with nullable link details',
    statuses: [200, 201, 202, 409], deps: ['Core Appointment', 'Auth profiles', 'EHR identity/case receipt for booking/approval/follow-up', 'Payment checkout', 'Video finalization', 'Records completion snapshot'], flags: ['VITAL_EDA_ENABLED', 'VITAL_EDA_APPOINTMENT_ENABLED'] },
  extras: { owner: 'Services Appointment', entry: 'lib/eda/appointment-extras-bff.ts', dispatch: 'targetAppointmentExtras',
    policy: ['lib/eda/appointment-paths.ts', 'appointmentRoute'], files: ['lib/opqrst.ts', 'lib/rating-criteria.ts'], tests: ['doctor-profile-ratings-pagination.test.ts', 'eda-remaining-owners.test.ts', 'opqrst.test.ts'],
    request: 'feedback requires four integer criterion scores 1..5 and current revision; legacy scalar rating retired; opqrst UUID patient; typed intake cursors',
    response: 'feedback receipt or complete paged intake projection; readOpqrst normalizes clinical intake', statuses: [200], deps: ['Core Appointment'], flags: ['VITAL_EDA_ENABLED', 'VITAL_EDA_APPOINTMENT_ENABLED'] },
  completion: { owner: 'Services Completion/Profile', entry: 'lib/eda/completion-bff.ts', dispatch: 'targetCompletion',
    policy: ['lib/eda/completion-route-policy.ts', 'completionRouteAllowed'],
    files: ['lib/eda/completion-dto.ts', 'lib/eda/completion-consent-list.ts', 'lib/eda/completion-notifications.ts','lib/admin-reporting.ts','lib/eda/completion-paths.ts'],
    tests: ['eda-completion-aggregates.test.ts', 'eda-completion-qr.test.ts','admin-dashboard-bff.test.ts','admin-reporting-bff.test.ts'],
    request: 'Patient GET own consent status; admin GET optional patientId consent filter; patient POST explicit acceptance and current agreementVersion, same-origin, optional UUID idempotency key',
    response: 'Admin account totals, appointment modes, monthly outcomes and joint doctor leaders without financial dependency; separate bounded period reads for PayMongo sandbox collections, criterion satisfaction and completed visits by specialty; patient dashboard or authorized consent receipts',
    statuses: [200, 201], deps: ['Core Completion/Profile', 'Appointment composition for patient dashboard', 'notification Gateway inbox'], flags: ['VITAL_EDA_ENABLED', 'VITAL_EDA_COMPLETION_ENABLED'] },
  payment: { owner: 'Services Payment', entry: 'lib/eda/payment-bff.ts', dispatch: 'targetPayment',
    policy: ['lib/eda/mode-policy.ts', 'isPaymentCommand'], files: ['lib/eda/payment.ts', 'lib/eda/payment-dto.ts', 'lib/payment-checkout-url.ts'], tests: ['eda-payment.test.ts'],
    request: 'empty body only; UUID appointment and stable operation header; POST checkout, PATCH reconcile', response: 'paymentEnvelopeV1; operationStatus, recoveryState, retryAfterSeconds and payment projection; pending/unknown is 202',
    statuses: [200, 202], deps: ['Core Appointment authorization', 'Integrations Payment', 'PayMongo through backend owner only'], flags: ['VITAL_EDA_ENABLED', 'VITAL_EDA_PAYMENT_ENABLED'] },
  records: { owner: 'Services Records; EHR clinical authority', entry: 'lib/eda/records-bff.ts', dispatch: 'targetRecords',
    policy: ['lib/eda/records-paths.ts', 'recordsRoute'], files: ['lib/eda/records.ts', 'lib/eda/records-dto.ts', 'lib/eda/records-composition.ts', 'lib/eda/records-upload.ts', 'lib/eda/records-pages.ts', 'lib/patient-file-open.ts'],
    tests: ['eda-records.test.ts', 'health-records-route.test.ts', 'patient-file-open.test.ts', 'doctor-record-snapshot.test.ts'],
    request: 'recordsRoute and strict branch-specific document/snapshot/clinical/upload schemas; prescription catalog ID and name; UUID identifiers and operation IDs',
    response: 'decodeRecordsV1; legacy documents/files/patient directory/clinical projection; operation receipt or validated file-open response',
    statuses: [200, 201, 202, 303, 409, 422, 503], deps: ['Core Records/Appointment access plan', 'EHR via Gateway', 'Payment authorization for vitals', 'object storage/scanner/rendering for artifacts'], flags: ['VITAL_EDA_ENABLED', 'VITAL_EDA_RECORDS_ENABLED'] },
  recordsIntegration: { owner: 'Services Records; EHR clinical authority', entry: 'lib/eda/records-bff.ts', dispatch: 'targetRecordsIntegration',
    files: ['lib/eda/records.ts', 'lib/eda/records-dto.ts', 'lib/gateway-actor.ts'], tests: ['eda-records.test.ts'],
    request: 'GET trusted EHR reader; POST requireVitalDoctorIntegrationWriter; kind from wrapper literal; allowlisted query or strict document input',
    response: 'typed document list/issuance projection; unchanged public integration envelope', statuses: [200, 201, 202, 409],
    deps: ['Core Records/Appointment', 'Auth identities', 'EHR document operation receipt with signed medicine classifications'], flags: ['VITAL_EDA_ENABLED', 'VITAL_EDA_RECORDS_ENABLED'] },
  video: { owner: 'Services Video (not Auth Google login)', entry: 'lib/eda/video-bff.ts', dispatch: 'targetVideo',
    policy: ['lib/eda/video-paths.ts', 'videoRouteAllowed'], files: ['lib/eda/video.ts', 'lib/eda/video-dto.ts', 'lib/eda/video-cookie.ts'], tests: ['eda-video.test.ts', 'eda-video-transport.test.ts', 'meeting-links.test.ts'],
    request: 'Retired Meet automation endpoint; accepts no active OAuth or generation commands',
    response: '410 MEET_AUTOMATION_RETIRED with safe manual-link guidance and expired binding cookie', statuses: [410],
    deps: [], flags: [] },
  messaging: { owner: 'Services Messaging', entry: 'lib/eda/messaging-bff.ts', dispatch: 'targetMessaging',
    policy: ['lib/eda/messaging-route-policy.ts', 'messagingRoute'], files: ['lib/eda/messaging.ts', 'lib/eda/messaging-dto.ts', 'lib/eda/messaging-paths.ts'],
    tests: ['eda-messaging-bff.test.ts', 'messaging-ui-state.test.ts'], request: 'strict message/read/hold schemas; before cursor; same-origin writes; clientMessageId or stable hold operation ID',
    response: 'conversations/history/send/read/hold metadata; no admin transcript DTO', statuses: [200, 201, 429], deps: ['Core Messaging/Appointment', 'Auth counterpart names'], flags: ['VITAL_EDA_ENABLED', 'VITAL_EDA_MESSAGING_ENABLED'] },
  stream: { owner: 'Services Appointment or Messaging SSE', entry: 'lib/eda/stream-bff.ts', dispatch: 'targetStream',
    files: ['lib/eda/stream-transport.ts', 'lib/eda/appointment-read-dto.ts', 'lib/payment-checkout-url.ts'], tests: ['eda-sse.test.ts', 'messaging-ui-state.test.ts'],
    request: 'GET only; no query; doctor requests or patient/doctor appointment messages; UUID resource and session deadline',
    response: 'text/event-stream; bounded requests/message frames, no-store/no-transform; cancellation and expiry close stream', statuses: [200, 400, 401, 403, 503],
    deps: ['backend SSE owner', 'Appointment/Messaging authorization', 'Auth profile composition for request frames'], flags: ['VITAL_EDA_ENABLED', 'VITAL_EDA_SSE_ENABLED'] },
  qr: { owner: 'Services Profile QR', entry: 'lib/eda/profile-qr-bff.ts', dispatch: 'targetProfileQr',
    policy: ['lib/eda/profile-qr-paths.ts', 'profileQrRoute'], files: ['lib/eda/profile-qr-upload.ts', 'lib/eda/profile-qr-transport.ts'], tests: ['eda-completion-qr.test.ts'],
    request: 'doctor session; no query; same-origin writes; multipart image/provider descriptor or strict isActive boolean; UUID operation',
    response: 'QR list/receipt or hash-verified image bytes; pending is503 Retry-After5; rejected422; never fabricated success', statuses: [200, 422, 503],
    deps: ['Core Profile QR', 'backend artifact validation/storage'], flags: ['VITAL_EDA_ENABLED', 'VITAL_EDA_PROFILE_QR_ENABLED'] },
  portal: { owner: 'Services Portal Integrations/Profile/Appointment', entry: 'lib/eda/portal-integrations-bff.ts', dispatch: 'targetPortalIntegration',
    policy: ['lib/eda/portal-integrations-route-policy.ts', 'portalIntegrationRouteAllowed'],
    files: ['lib/eda/portal-integrations-paths.ts', 'lib/eda/portal-doctor-provision-bff.ts', 'lib/gateway-actor.ts', 'lib/integration-api.ts', 'lib/trace-departments.ts'],
    tests: ['eda-portal-integrations.test.ts', 'eda-portal-provision.test.ts', 'integration-api.test.ts'],
    request: 'trusted Gateway source plus expiry; allowlisted pagination/filters; doctors POST alias-conflict validation and stable Idempotency-Key; TRACE-verified receipt',
    response: 'doctor/patient/staff appointment or patient history/bootstrap DTO; provisioning201; subject and page/association fences', statuses: [200, 201],
    deps: ['Core Profile/Appointment', 'Payment/Video staff projections', 'Auth identities', 'TRACE department on provisioning'], flags: ['VITAL_EDA_ENABLED', 'VITAL_EDA_COMPLETION_ENABLED'] },
  profile: { owner: 'Services Profile', entry: 'lib/eda/profile.ts', dispatch: 'createProfileClient',
    files: ['lib/eda/doctor-directory-query.ts', 'lib/eda/admin-doctors-bff.ts', 'lib/rating-criteria.ts', 'lib/eda/admin-directory.ts', 'lib/admin-management.ts', 'lib/eda/profile-dto.ts', 'lib/eda/profile-mutations.ts', 'lib/eda/patient-onboarding.ts', 'lib/eda/patient-workflow.ts'],
    tests: ['doctor-profile-ratings-pagination.test.ts', 'eda-profile.test.ts', 'eda-profile-boundaries.test.ts', 'eda-profile-registration.test.ts', 'admin-management.test.ts'],
    request: 'admin doctors bounded page/pageSize/search, duplicate/unknown query rejection, exact-path GET transport admission and private doctorId lookup; global owner filtering; route-specific Profile read/mutation; signed scope and resource; stable operation ID on target mutations; see handler for allowed fields',
    response: 'Profile V1 decoder with bounded admin doctors page and legacy browser projection; Auth identity and EHR fields remain independently owned', statuses: [200, 201],
    deps: ['Core Profile', 'Auth identity via Gateway', 'TRACE/EHR for bound onboarding/admin workflows'], flags: ['VITAL_EDA_ENABLED'] },
  registration: { owner: 'Gateway/Auth identity; Services Profile registration receipt', entry: 'lib/eda/public-registration.ts', dispatch: 'targetPublicRegistration',
    files: ['lib/eda/profile-registration.ts', 'lib/eda/profile-dto.ts'], tests: ['eda-public-registration.test.ts', 'eda-profile-registration.test.ts'],
    request: 'public registration schema; no browser-selected privileged Profile marker; independently verified pre-OTP purpose', response: 'Auth registration challenge and backend registration provenance, not authenticated login',
    statuses: [200, 201, 400, 409, 503], deps: ['Gateway/Auth registration', 'Services Profile registration receipt/bootstrap'], flags: ['VITAL_EDA_ENABLED'] },
  retiredBrief: {owner:'Services Appointment authorizes read; Web retires intake brief',entry:'lib/eda/retired-intake-brief.ts',dispatch:'retiredIntakeBrief',files:['lib/auth.ts','lib/eda/appointment-revisions-paths.ts'],tests:['eda-appointment-revisions.test.ts'],request:'Authenticated assigned doctor, same-origin writes; owning complaint read verifies membership and ownership without forwarding any mutation',response:'no-store 410 APPOINTMENT_INTAKE_BRIEF_RETIRED; rotated session headers preserved; no clinical response body',statuses:[400,401,403,410,503],deps:['Core Appointment read authorization','Gateway session'],flags:['VITAL_EDA_ENABLED','VITAL_EDA_APPOINTMENT_ENABLED']},
  doctorCredentials:{owner:'Auth credentials through Gateway; Core membership authorization',entry:'lib/eda/doctor-credentials.ts',dispatch:'reissueDoctorCredentials',files:['lib/auth.ts','lib/eda/profile.ts'],tests:['doctor-credentials.test.ts'],request:'Same-origin authenticated POST; current Core admin and target doctor UUID membership; bounded Auth call',response:'safe credential reissue acknowledgment, rotated token and cookies; no password returned',statuses:[200,400,401,403,404,502,503],deps:['Core Profile','Gateway','Auth'],flags:['VITAL_EDA_ENABLED']},
  sessionActivity: {owner:'Gateway-owned idle session window',entry:'lib/session-activity-bff.ts',dispatch:'sessionActivity',files:['lib/auth.ts','lib/cookies.ts','lib/gateway.ts'],tests:['session-activity.test.ts'],request:'Authenticated passive session validation; status GET never extends activity; heartbeat POST requires same origin and genuine interaction',response:'no-store authoritative idle window; forwarded rotated access token and cookies; expired401 distinct from retryable unavailable503',statuses:[200,401,403,503],deps:['Gateway session status and heartbeat'],flags:[]},
  auth: { owner: 'UHSE_AUTH via Gateway; Web session adapter', entry: 'lib/gateway.ts',
    files: ['lib/auth.ts', 'lib/cookies.ts', 'lib/session-response.ts', 'lib/auth-error-response.ts', 'lib/password-policy.ts'],
    tests: ['auth-policy.test.ts', 'bff-auth.test.ts', 'cookies.test.ts', 'session-response.test.ts', 'sso-session.test.ts'],
    request: 'route-local Auth fields; upstream owns identity/OTP/password/refresh validation', response: 'Gateway Auth result adapted by wrapper; sessions requiring a password change defer VITAL profile setup until the updated session is restored',
    statuses: [200, 202, 400, 401], deps: ['Gateway', 'UHSE_AUTH', 'Services Profile when materializing a VITAL session'], flags: [] },
  ehr: { owner:'Web authenticated clinical retirement',entry:'lib/retired-clinical-feature.ts',dispatch:'retiredClinicalFeature',files:['lib/auth.ts'],tests:['ehr-biometric.test.ts'],request:'Canonical authenticated session; no EHR forwarding',response:'410 CLINICAL_FEATURE_RETIRED',statuses:[401,410,503],deps:['Gateway/Auth session'],flags:[] },
  analytics: { owner: 'BGH_ANALYTICS via Gateway', entry: 'lib/gateway.ts', dispatch: 'gatewayAnalytics', files: [], tests: ['eda-remaining-owners.test.ts'],
    request: 'admin session; dashboard forwards query; refresh uses POST with system/correlation headers', response: 'upstream analytics payload; refresh202 not completed batch', statuses: [200, 202], deps: ['Gateway/Analytics'], flags: [] },
  export: { owner: 'Services Completion analytics export', entry: 'lib/eda/completion-export.ts', dispatch: 'targetCompletionExport', files: ['lib/eda/completion-dto.ts'], tests: ['eda-completion-aggregates.test.ts'],
    request: 'analytics directional internal service/key; bounded typed cursor/upperBound export', response: 'version1 private page composed to export contract; no browser session', statuses: [200, 401, 503], deps: ['Core Completion/Appointment'], flags: ['VITAL_EDA_ENABLED', 'VITAL_EDA_COMPLETION_ENABLED'] },
  welcome: { owner: 'Web session presentation only', entry: 'lib/auth.ts', dispatch: 'requireBffSession', files: ['lib/cookies.ts'], tests: ['bff-auth.test.ts'],
    request: 'session only; wrapper has no portal-role check', response: 'success/message/data:{role,userId,email}; not a domain read', statuses: [200], deps: ['Gateway session', 'Services Profile materialization when enabled'], flags: [] },
  address: { owner: 'Web Philippine address lookup', entry: 'lib/ph-address.ts', dispatch: 'listRegions', files: [], tests: ['ph-address.test.ts'],
    request: 'public level/islandGroup/region/province/city/district/q query; supported levels only', response: 'success/data address options; unsupported level400', statuses: [200, 400, 500], deps: ['Philippine address data source'], flags: [] },
  trace: { owner: 'TRACE clinical specialty directory via Gateway', entry: 'lib/trace-departments.ts', dispatch: 'getTraceDepartments', files: [], tests: ['eda-remaining-owners.test.ts'],
    request: 'resolved BFF session; Gateway bearer lookup explicitly requests category=specialty', response: 'success/data:{departments} with verified clinical UUID/name pairs; catalog failures retryable503', statuses: [200, 500, 503], deps: ['Gateway session and TRACE active specialty lookup'], flags: [] },
  e2e: { owner: 'Auth test-support credential consumer', entry: 'lib/e2e-test-support.ts', dispatch: 'authorizeE2ETestSupport', files: ['lib/internal-auth.ts'], tests: ['auth-policy.test.ts'],
    request: 'authorizeE2ETestSupport environment/internal-key gate and e2eIdentitySchema email', response: 'temporary credential consumed once; no-store', statuses: [200, 400, 502], deps: ['Auth internal E2E credential capture'], flags: ['E2E_TEST_SUPPORT_ENABLED', 'APP_ENV not production'] },
  readiness: { owner: 'VITAL Services EDA API via Gateway-protected Web readiness wrapper', entry: 'lib/eda/transport.ts', dispatch: 'edaReadiness',
    files: ['lib/eda/transport.ts'], tests: ['eda-readiness.test.ts'], request: 'GET with the Gateway shared secret; no user session or actor assertion',
    response: 'ready or not_ready status; 200/503; invalid Gateway secret403', statuses: [200, 403, 503],
    deps: ['Gateway shared secret', 'VITAL Services /internal/readiness over verified mTLS'], flags: ['VITAL_EDA_ENABLED'] },
  retired: { owner: 'Retired; no replacement dispatch', files: [], tests: ['retired-concerns.test.ts'], request: 'no input consumed; no auth authority inferred', response: 'success:false/message retired', statuses: [410], deps: [], flags: [] },
  worker: { owner: 'Services Appointment maintenance worker', files: [], tests: ['eda-ingress-policy.test.ts'], request: 'legacy HTTP maintenance entry deliberately unavailable', response: 'success:false/code:EDA_MAINTENANCE_WORKER_OWNED', statuses: [503], deps: ['backend worker instead of public HTTP job bridge'], flags: ['VITAL_EDA_ENABLED'] },
};

const rules = new Map();
function add(family, declarations) {
  for (const line of declarations.trim().split('\n')) {
    const [verbs, path, dispatch] = line.trim().split(/\s+/);
    for (const method of verbs.split(',')) {
      const key = method + ' ' + path;
      if (rules.has(key)) throw new Error('Duplicate route review: ' + key);
      rules.set(key, { family, ...(dispatch ? { dispatch } : {}) });
    }
  }
}
add('audit', `GET /api/admin/audit-logs
POST /api/admin/audit-logs/export`);
add('intelligence', `
GET /api/admin/analytics/symptoms
GET /api/admin/analytics/symptoms/export
GET,POST,PATCH,DELETE /api/patient/intakes
GET /api/patient/intakes/catalog
GET /api/patient/intakes/status
POST /api/patient/intakes/analyze
POST /api/patient/intakes/confirm
POST /api/patient/intakes/recommendations
GET,POST,PATCH,DELETE /api/admin/ai/sandbox
GET /api/admin/ai/sandbox/catalog
GET /api/admin/ai/sandbox/status
POST /api/admin/ai/sandbox/analyze
POST /api/admin/ai/sandbox/confirm
POST /api/admin/ai/sandbox/recommendations
GET,POST,PATCH,DELETE /api/doctor/ai/sandbox
GET /api/doctor/ai/sandbox/catalog
GET /api/doctor/ai/sandbox/status
POST /api/doctor/ai/sandbox/analyze
POST /api/doctor/ai/sandbox/confirm
POST /api/doctor/ai/sandbox/recommendations
POST /api/admin/analytics/clusters/label
`);
add('retiredBrief', `GET,POST /api/doctor/appointments/[appointmentId]/intake-brief`);
add('patientRatings', `GET /api/patient/doctors/[doctorId]/ratings`);
add('slotBatch', `POST /api/doctor/schedule/preview
POST /api/doctor/schedule/batch`);
add('intakeConfig', `GET /api/patient/intakes/config`);
add('appointment', `GET /api/doctor/appointments/[appointmentId]/access
POST /api/doctor/appointments/[appointmentId]/access/redeem
GET /api/patient/appointments/[appointmentId]/access
GET /api/patient/appointments/[appointmentId]/access/code
POST /api/patient/appointments/[appointmentId]/access/reissue
POST /api/patient/appointments/[appointmentId]/access/withdraw`);
add('revisions', `
GET /api/appointments/[appointmentId]/chief-complaint
PATCH /api/doctor/appointments/[appointmentId]/chief-complaint
GET /api/admin/doctors/[authId]/ratings
POST /api/doctor/date-blocks/preview
POST /api/doctor/date-blocks/batch`);
add('notifications', `
GET /api/notifications
PATCH /api/notifications/[notificationId]/read`);
add('appointment', `
GET /api/doctor/appointment-requests
GET /api/doctor/dashboard
GET /api/doctor/appointments
GET,POST /api/doctor/schedule
DELETE,PATCH /api/doctor/schedule/[slotId]
GET,POST /api/doctor/date-blocks
DELETE /api/doctor/date-blocks/[blockId]
PATCH /api/doctor/appointment-requests/[appointmentId]/approve
PATCH /api/doctor/appointment-requests/[appointmentId]/reject
PATCH /api/doctor/appointments/[appointmentId]/cancel
PATCH /api/doctor/appointments/[appointmentId]/reschedule
POST /api/doctor/appointments/[appointmentId]/follow-up
GET,POST /api/patient/appointments
PATCH /api/patient/appointments/[appointmentId]/cancel
PATCH /api/patient/appointments/[appointmentId]/reschedule
PATCH /api/patient/appointments/[appointmentId]/accept-reschedule
PATCH /api/patient/appointments/[appointmentId]/decline-reschedule
GET /api/patient/doctors
GET /api/patient/doctors/[doctorId]/availability
PATCH /api/appointments/[appointmentId]/complete`);
add('extras', `
POST /api/appointments/[appointmentId]/feedback
GET /api/doctor/patients/[patientId]/opqrst`);
add('completion', `
GET /api/patient/dashboard
GET /api/admin/dashboard
GET /api/admin/dashboard/collections
GET /api/admin/dashboard/satisfaction
GET /api/admin/dashboard/specialties
GET /api/admin/consent
GET,POST /api/auth/consent`);
add('payment', 'PATCH,POST /api/patient/appointments/[appointmentId]/payment');
add('bookingAcknowledgment', `
GET /api/patient/appointments/[appointmentId]/booking-acknowledgment
GET /api/patient/appointments/[appointmentId]/booking-acknowledgment/file
GET /api/doctor/appointments/[appointmentId]/booking-acknowledgment
GET /api/doctor/appointments/[appointmentId]/booking-acknowledgment/file`);
add('appointment','PATCH /api/doctor/appointments/[appointmentId]/no-show');
add('acknowledgment', `
GET /api/patient/appointments/[appointmentId]/acknowledgment
GET /api/patient/appointments/[appointmentId]/acknowledgment/file
GET /api/patient/appointments/[appointmentId]/receipt
GET /api/patient/appointments/[appointmentId]/receipt/file
GET /api/admin/appointments/[appointmentId]/acknowledgment
GET /api/admin/appointments/[appointmentId]/acknowledgment/file`);
add('records', `
GET,POST /api/doctor/signing-profile
GET /api/documents/medical-certificate/[documentId]
GET /api/documents/medical-certificate/[documentId]/file
GET /api/documents/prescription/[documentId]
GET /api/documents/prescription/[documentId]/file
GET,POST /api/patient/files
GET /api/patient/files/[recordId]/file
GET /api/patient/documents
GET /api/patient/documents/[documentType]/[documentId]/file
GET,POST /api/patient/records
GET /api/patient/records/operations/[operationId]
GET /api/patient/health-records
POST /api/patient/health-records/[section]
GET /api/patient/health-records/catalogs/[catalog]
GET /api/doctor/patients
GET /api/doctor/patients/[patientId]/record
POST /api/doctor/patients/[patientId]/snapshot
GET /api/doctor/appointments/[appointmentId]/vitals
POST /api/doctor/appointments/[appointmentId]/prescriptions
POST /api/doctor/appointments/[appointmentId]/medical-certificates
GET /api/doctor/records/operations/[operationId]
GET /api/doctor/records/files/[assetId]/file`);
add('recordsIntegration', `
GET,POST /integrations/v1/prescriptions
GET,POST /integrations/v1/medical-certificates`);
add('mayaRetired','POST /api/webhooks/maya');
add('xenditWebhook','POST /api/webhooks/xendit');
add('paymongoWebhook', 'POST /api/webhooks/paymongo');
add('video', `
GET,DELETE /api/doctor/google-meet
POST /api/doctor/google-meet/start
GET /api/doctor/google-meet/callback
POST /api/doctor/google-meet/generate`);
add('messaging', `
GET /api/messages/conversations
GET,POST /api/appointments/[appointmentId]/messages
PATCH /api/appointments/[appointmentId]/messages/read
GET /api/admin/messaging/conversations
POST,DELETE /api/admin/messaging/conversations/[conversationId]/hold`);
add('stream', `
GET /api/doctor/appointment-requests/stream
GET /api/appointments/[appointmentId]/messages/stream`);
add('qr', `
GET,POST /api/doctor/payment-qr
PATCH /api/doctor/payment-qr/[qrId]
GET /api/doctor/payment-qr/[qrId]/file
GET /api/doctor/payment-qr/operations/[operationId]`);
add('portal', `
GET,POST /integrations/v1/doctors
GET /integrations/v1/patients
GET /integrations/v1/appointments
GET /integrations/v1/patient/appointments
POST /integrations/v1/patient/bootstrap`);
add('onboardingPrefill','GET /api/patient/profile/onboarding-prefill');
add('appointment',`GET,POST /api/doctor/appointments/[appointmentId]/ehr/final-diagnosis
GET /api/doctor/appointments/[appointmentId]/ehr/status
POST /api/doctor/appointments/[appointmentId]/ehr/retry
GET /api/patient/appointments/[appointmentId]/ehr/status`);
add('profile', `
GET /api/doctor/profile
PATCH /api/doctor/profile targetDoctorUpdate
POST /api/doctor/onboarding targetDoctorOnboarding
POST /api/doctor/profile/onboarding targetDoctorOnboarding
GET /api/patient/profile
PATCH /api/patient/profile gatewayUpdateEHRPatient
POST /api/patient/profile/onboarding targetPatientOnboarding
POST /api/patient/profile/registration targetRegistrationBootstrap
GET /api/patient/ehr-record-notice targetPatientRecordNotice
POST /api/patient/ehr-record-notice targetPatientRecordNotice
GET /api/admin/doctors
POST /api/admin/doctors targetAdminProvision
PATCH /api/admin/doctors targetAdminSpecialty
GET /api/admin/users adminDirectory
GET /api/admin/patients adminDirectory
PATCH /api/admin/users gatewayJson
GET /api/admin/membership
GET /internal/users/[user_id]/roles createEdaTransport
GET /api/auth/me
PATCH /api/auth/me gatewayFetchWithHeaders`);
add('doctorCredentials','POST /api/admin/doctors/[authId]/credentials');
add('registration', 'POST /api/auth/register');
add('sessionActivity', `GET /api/auth/session/status
POST /api/auth/session/heartbeat`);
add('auth', `
POST /api/auth/login gatewayLoginWithHeaders
POST /api/auth/login/resend gatewayResendLoginOtp
POST /api/auth/logout gatewayLogout
POST /api/auth/refresh gatewayRefreshWithHeaders
GET /api/auth/session gatewayBootstrapSessionWithHeaders
POST /api/auth/sso/callback gatewaySSOCallbackWithHeaders
POST /api/auth/verify gatewayVerifyEmailWithHeaders
POST /api/auth/verify-2fa gatewayVerify2FAWithHeaders
POST /api/auth/verify/resend gatewayResendVerification
GET /api/auth/google/url gatewayGoogleUrl
POST /api/auth/password/forgot gatewayForgotPassword
POST /api/auth/password/reset gatewayResetPassword
POST /api/auth/password/change gatewayUpdateMyPassword
POST /api/auth/me/password gatewayUpdateMyPassword
POST /api/auth/me/profile-picture gatewayUploadMyProfilePicture
POST /api/doctor/profile/picture gatewayUploadMyProfilePicture
`);
add('ehr', `
POST /api/patient/appointments/[appointmentId]/vitals
GET /api/patient/ehr-access/session
POST /api/patient/ehr-access/end-session
POST /api/patient/ehr-access/face-capture-sessions
POST /api/patient/ehr-access/face-capture-sessions/[sessionId]/complete`);
add('intelligence', `GET /api/admin/analytics/patterns
GET /api/admin/analytics/dashboard
POST /api/admin/analytics/batches/refresh`);
add('analytics', `GET /api/admin/analytics/batches/current`);
add('readiness', 'GET /api/internal/vital/readiness edaReadiness');
add('export', 'GET /api/internal/analytics/v1/pre-consultations');
add('welcome', `
GET /api/patient
GET /api/doctor
GET /api/admin`);
add('address', 'GET /api/ph-address');
add('trace', 'GET /api/trace/departments');
add('e2e', 'POST /api/test-support/e2e/credentials/consume');
add('retired', `
GET /api/admin/concerns
PATCH /api/admin/concerns/[concernId]
POST /api/appointments/[appointmentId]/concerns`);
add('worker', 'POST /api/internal/appointments/auto-complete');
add('patientDispute', `
GET /api/patient/appointments/[appointmentId]/appeal-status
POST /api/patient/appointments/[appointmentId]/appeal
POST /api/patient/appointments/[appointmentId]/dispute-evidence
POST /api/patient/appointments/[appointmentId]/acknowledge
POST /api/patient/appointments/[appointmentId]/reject-completion`);
add('disputeReview', 'GET /api/admin/disputes');
add('traceDisputeCallback', 'POST /integrations/v1/trace-disputes/[action]');

function ast(text, file) { return require('typescript').createSourceFile(file, text, 99, true); }
function visit(node, predicate) {
  const ts = require('typescript'), result = [];
  function walk(item) { if (predicate(item)) result.push(item); ts.forEachChild(item, walk); }
  walk(node); return result;
}
function resolveImport(file, specifier) {
  const path = specifier.startsWith('@/') ? specifier.slice(2) : specifier.startsWith('.')
    ? relative(web, resolve(web, dirname(file), specifier)).replaceAll('\\', '/') : null;
  return path ? path + (path.endsWith('.ts') || path.endsWith('.tsx') ? '' : '.ts') : null;
}
function handler(file, method, read, seen = new Set()) {
  if (seen.has(file)) throw new Error('Cyclic route re-export');
  seen.add(file);
  const ts = require('typescript'), text = read(file), tree = ast(text, file);
  for (const node of tree.statements) {
    if (ts.isExportDeclaration(node) && node.moduleSpecifier && node.exportClause && ts.isNamedExports(node.exportClause)) {
      const binding = node.exportClause.elements.find(item => item.name.text === method);
      if (binding) return handler(resolveImport(file, node.moduleSpecifier.text), binding.propertyName?.text ?? method, read, seen);
    }
    if (!node.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword)) continue;
    if (ts.isFunctionDeclaration(node) && node.name?.text === method) return { file, tree, node: node.body, text, chain: [...seen] };
    if (ts.isVariableStatement(node)) for (const declaration of node.declarationList.declarations)
      if (declaration.name.getText(tree) === method && declaration.initializer) return { file, tree, node: declaration.initializer, text, chain: [...seen] };
  }
  throw new Error('Exported handler missing: ' + method);
}
function calls(node) {
  const ts = require('typescript');
  return visit(node, item => ts.isCallExpression(item)).map(item => item.expression.getText());
}
function dispatchBinding(entry, symbol) {
  const ts = require('typescript');
  for (const node of entry.tree.statements) {
    if (ts.isImportDeclaration(node) && node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings)) {
      const binding = node.importClause.namedBindings.elements.find(item => item.name.text === symbol);
      if (binding) return { file: resolveImport(entry.file, node.moduleSpecifier.text), symbol: binding.propertyName?.text ?? symbol };
    }
    if (ts.isFunctionDeclaration(node) && node.name?.text === symbol) return { file: entry.file, symbol };
  }
  return null;
}
const policyCatalogs = new Map();
function policyProbe(file, symbol, paths, method, read, environment = {}) {
  // Only reviewed pure routing tables are evaluated; no BFF/transport or Web runtime is loaded.
  const allowed = new Set(['lib/eda/appointment-revisions-paths.ts', 'lib/eda/appointment-paths.ts', 'lib/eda/completion-route-policy.ts',
    'lib/eda/messaging-route-policy.ts', 'lib/eda/profile-qr-paths.ts', 'lib/eda/records-paths.ts',
    'lib/eda/video-paths.ts', 'lib/eda/portal-integrations-route-policy.ts', 'lib/eda/mode-policy.ts']);
  const sources = new Map([...allowed].map(name => [name, read(name)]));
  const catalogKey = hash([...sources].map(([name, text]) => name + ':' + hash(text)).join('|') + JSON.stringify(environment));
  const cache = policyCatalogs.get(catalogKey) ?? new Map();
  const zod = require('zod');
  function load(name) {
    if (!allowed.has(name)) throw new Error('Policy dependency not reviewed: ' + name);
    if (cache.has(name)) return cache.get(name);
    const ts = require('typescript'), output = ts.transpileModule(sources.get(name), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    const exports = {}; cache.set(name, exports);
    const context = vm.createContext({ exports, URL, process: { env: Object.freeze({ ...environment }) }, require: specifier => {
      if (specifier === 'zod') return zod;
      return load(resolveImport(name, specifier));
    } });
    new vm.Script(output, { filename: name }).runInContext(context, { timeout: 5000 });
    return exports;
  }
  const probes = paths.map(path => {
    const table = load(file);
    if (typeof table[symbol] !== 'function') throw new Error('Policy symbol missing: ' + symbol);
    // Calls also have a deadline; an edited routing table cannot hang inventory generation.
    const context = vm.createContext({ table, symbol, path, method });
    const value = new vm.Script('table[symbol](path, method)').runInContext(context, { timeout: 5000 });
    return { path, method, accepted: Boolean(value), result: value == null ? null : JSON.parse(JSON.stringify(value)) };
  });
  policyCatalogs.set(catalogKey, cache);
  return probes;
}
function ingressProbe(paths, method, read, environment) {
  const ts = require('typescript'), text = read('proxy.ts'), tree = ast(text, 'proxy.ts');
  const proxy = tree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'proxy');
  const statements = proxy?.body?.statements ?? [];
  const contract = statements.find(node => ts.isVariableStatement(node)
    && node.declarationList.declarations.some(declaration => declaration.name.getText(tree) === 'contractRoute'));
  const guard = statements.find(node => ts.isIfStatement(node));
  if (!contract || !guard || !calls(guard.expression).includes('edaModeEnabled') || !calls(guard.expression).includes('edaRouteAllowed'))
    throw new Error('Reviewed contractRoute/EDA ingress guard is missing.');
  const declaration = contract.getText(tree), condition = guard.expression.getText(tree);
  const policy = policyProbe('lib/eda/mode-policy.ts', 'edaRouteAllowed', paths, method, read, environment);
  return { condition, probes: policy.map(probe => {
    // Evaluate only the actual pure gate expression, never a Next handler or response.
    const context = vm.createContext({ pathname: probe.path, req: { method },
      edaModeEnabled: () => environment.VITAL_EDA_ENABLED === 'true', edaRouteAllowed: () => probe.accepted });
    const result = new vm.Script(declaration + '\n({contractRoute, blocked: Boolean(' + condition + ')});')
      .runInContext(context, { timeout: 5000 });
    return { ...probe, contractRoute: result.contractRoute, ingressGuardBlocked: result.blocked };
  }) };
}
function examples(path) {
  let result = [path];
  if (path === '/integrations/v1/trace-disputes/[action]') {
    return ['events', 'refund-confirmed', 'timeout'].map(action => path.replace('[action]', action));
  }
  for (const [parameter, values] of Object.entries({ documentType: ['prescription', 'medical-certificate'], section: ['bmi', 'allergies'], catalog: ['allergens', 'conditions', 'medicines', 'diagnostic-services'] }))
    result = result.flatMap(item => item.includes('[' + parameter + ']') ? values.map(value => item.replace('[' + parameter + ']', value)) : [item]);
  return result.map(item => item.replace(/\[[^/]+\]/g, uuid));
}
const snippetCache = new Map();
function snippets(file, text) {
  const key = file + ':' + hash(text);
  if (snippetCache.has(key)) return structuredClone(snippetCache.get(key));
  const ts = require('typescript'), tree = ast(text, file);
  const result = { validators: [], statuses: [], errors: [], cookies: [], dependencies: [] };
  for (const node of visit(tree, item => ts.isCallExpression(item) || ts.isPropertyAssignment(item) || ts.isStringLiteral(item))) {
    const source = node.getText(tree), line = tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1;
    const evidence = { file, line, source: source.slice(0, 700) };
    if (ts.isCallExpression(node) && /(?:\.parse|\.safeParse|decode[A-Z]|readProfileBody|readRecordsUpload)/.test(node.expression.getText(tree))) result.validators.push(evidence);
    if (ts.isPropertyAssignment(node) && node.name.getText(tree) === 'status') result.statuses.push(evidence);
    if (ts.isStringLiteral(node) && /^(?:EDA|PROFILE|APPOINTMENT|PAYMENT|RECORD|VIDEO|MESSAG|SSE|COMPLETION|PORTAL|COMMAND|ACTOR)[A-Z0-9_]+$/.test(node.text)) result.errors.push(evidence);
    if (ts.isCallExpression(node) && /Cookie|SessionHeaders|materializeVitalSession/.test(node.expression.getText(tree))) result.cookies.push(evidence);
    if (ts.isStringLiteral(node) && node.text.startsWith('/internal/')) result.dependencies.push(evidence);
  }
  snippetCache.set(key, result);
  return structuredClone(result);
}
function walk(directory, root, output = []) {
  try {
    for (const entry of readdirSync(resolve(root, directory), { withFileTypes: true })) {
      const file = directory + '/' + entry.name;
      if (entry.isDirectory() && !['node_modules', '.next', 'generated'].includes(entry.name)) walk(file, root, output);
      else if (entry.isFile() && /\.(?:ts|tsx)$/.test(file) && !file.endsWith('/route.ts')) output.push(file);
    }
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  return output;
}
function roleFor(path, method, family) {
  if (family === 'traceDisputeCallback') return 'TRACE service through Gateway; no user session';
  if (family === 'retired' || family === 'worker') return 'none; endpoint unavailable';
  if (family === 'readiness') return 'Gateway service probe; no patient/doctor role or user session';
  if (family === 'welcome') return 'any resolved session; URL role label is not a role check';
  if (family === 'portal') return path.endsWith('/bootstrap') ? 'UHSE guest/EHR patient/VITAL guest or patient; VITAL membership'
    : path.endsWith('/patient/appointments') ? 'UHSE guest/EHR patient/VITAL patient; VITAL membership'
      : method === 'POST' ? 'EHR admin or trusted platform SuperAdmin' : 'EHR nurse/doctor/admin or trusted platform SuperAdmin';
  if (family === 'recordsIntegration') return method === 'GET' ? 'EHR nurse/doctor/admin or trusted platform SuperAdmin'
    : 'VITAL-system doctor plus same-subject doctor session/Profile marker; no SuperAdmin-only bypass';
  if (path === '/api/auth/consent') return method === 'POST' ? 'patient' : 'patient or admin';
  if (family === 'address' || family === 'registration') return 'public; no authenticated role required';
  if (family === 'export') return 'analytics internal service';
  if (path.startsWith('/internal/users/')) return 'Auth internal service; configured process subject, never queried user';
  if (family === 'e2e') return 'test-support internal caller; not ordinary patient/admin';
  if (family === 'trace') return 'any resolved BFF session';
  if (path === '/api/auth/me') return 'any resolved BFF session; Auth identity remains upstream-owned';
  if (path === '/api/doctor/profile' && method === 'GET') return 'resolved BFF session; Profile doctor reader checks marker/authority';
  if (family === 'records' && path.includes('/health-records/catalogs/')) return 'patient or doctor; catalog read exception';
  if (family === 'auth') return /\/me\/(password)$|\/password\/change$/.test(path) ? 'bearer token; upstream Auth authorization'
    : /\/picture$|profile-picture$/.test(path) ? 'resolved BFF session; upstream Auth authorization'
      : path.startsWith('/api/admin/') ? 'admin' : 'public exchange/challenge/refresh flow; not a Services domain role';
  if (path.startsWith('/api/admin/')) return 'admin';
  if (family === 'video' || family === 'qr' || path.startsWith('/api/doctor/')) return 'doctor';
  if (path.startsWith('/api/patient/')) return 'patient';
  return 'patient or doctor; owning Appointment participant fence';
}

const requestDetails = {
  '/api/auth/login': 'JSON email/password; trimmed nonempty email and nonempty password; OTP challenge202 vs materialized session200',
  '/api/auth/login/resend': 'JSON nonempty trimmed email; Gateway resend OTP',
  '/api/auth/verify': 'JSON email/code; verification challenge result before session materialization',
  '/api/auth/verify-2fa': 'JSON email/code; Gateway 2FA verification before materialization',
  '/api/auth/verify/resend': 'JSON truthy email; upstream verification resend; no stronger local email validation inferred',
  '/api/auth/sso/callback': 'POST JSON exchange_token, not Google Meet callback, not GET redirect; Gateway one-time exchange',
  '/api/auth/google/url': 'GET next query forwarded to Gateway Auth Google authorization URL; distinct from Video OAuth',
  '/api/auth/session': 'GET requires latest refresh-token cookie, not bearer-only bootstrap; upstream rotates refresh/access headers',
  '/api/auth/refresh': 'POST latest refresh-token cookie; rotated refresh cookie normalization; access token remains JSON',
  '/api/auth/logout': 'best-effort session/bearer/refresh lookup and upstream cleanup; local cookie clearing is not gated on successful upstream logout',
  '/api/auth/password/forgot': 'JSON trimmed nonempty email',
  '/api/auth/password/reset': 'JSON trimmed email/code and new_password; local password policy, upstream challenge verification',
  '/api/auth/password/change': 'Bearer token; JSON current_password/new_password; local password policy',
  '/api/auth/me/password': 'Bearer token; JSON current_password/new_password/confirm_password; equality and password policy',
  '/api/auth/me/profile-picture': 'session; multipart File named file; local wrapper does not bound bytes before formData',
  '/api/doctor/profile/picture': 'session; multipart File named file; Auth-owned picture, not Services artifact storage',
  '/api/admin/doctors/[authId]/credentials': 'admin session; path Auth UUID passed to Gateway credentials/reissue; no Services credential writer',
  '/api/admin/users': 'GET role/search/status/page/pageSize plus Profile membership filtering; PATCH userId/action revoke|restore|unlock and optional isAdmin; Auth owns access state',
  '/api/patient/profile': 'GET Auth/Profile/EHR booking composition; PATCH only contactNumber normalized to Philippine phone, EHR operation receipt and step-up cookie',
  '/api/patient/profile/onboarding': 'Patient session and idempotency key; validated contact number and address for EHR patient-self updates or validated demographics for registration; saved completion requires the current agreement, complete saved details and compatible EHR ownership',
  '/api/auth/me': 'GET Auth identity plus Profile flags; PATCH first_name/last_name required, optional middle_name/extension_name, Auth-only update',
  '/internal/users/[user_id]/roles': 'UUID queried user; exact auth service plus directional service key and configured VITAL_BFF_SERVICE_AUTH_ID; generic internal-api-key alone does not grant backend delegation',
};

const referenceCatalogs = new Map();
function routeReferences(path, root, read) {
  const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(escape(path).replace(/\\\[[^\]]+\\\]/g, '(?:\\$\\{[^}]+\\}|[^/\\s\x22\x27\x60]+)') + '(?=[?\x22\x27\x60\\s]|$)');
  const matches = [];
  // Discover call sites once per inventory process; re-read matched evidence so
  // its reported hashes/lines are current. This is not exhaustive UI coverage.
  if (!referenceCatalogs.has(root)) referenceCatalogs.set(root,
    ['app', 'components', 'lib', 'tests', 'playwright'].flatMap(dir => walk(dir, root)).map(file => ({ file, text: readFileSync(resolve(root, file), 'utf8') })));
  for (const candidate of referenceCatalogs.get(root)) {
    if (!pattern.test(candidate.text)) continue;
    const file = candidate.file, text = read(file), lines = text.split(/\r?\n/);
    const linesMatched = lines.flatMap((line, index) => pattern.test(line) ? [{ line: index + 1, source: line.trim().slice(0, 500) }] : []);
    if (linesMatched.length) matches.push({ file, sha256: hash(text), references: linesMatched,
      kind: file.startsWith('tests/') ? 'route_test_source_reference' : file.startsWith('playwright/') ? 'journey_source_reference' : 'caller_source_reference', execution: 'not_run' });
  }
  return matches;
}

/** Synchronous inventory helper. A second argument permits isolated read-only fixtures.
 * reviewed means static source review only. No request, provider or Web test is run.
 */
export function reviewRouteContract(route, options = {}) {
  const root = options.webRoot ?? web;
  const read = file => {
    if (typeof file !== 'string' || file.includes('\\') || file.startsWith('/') || file.split('/').some(part => part === '..' || part === '.')) throw new Error('Unsafe evidence path');
    return options.readSource ? options.readSource(file) : readFileSync(resolve(root, file), 'utf8');
  };
  const gates = [], evidence = new Map();
  const issue = (code, file, detail) => gates.push({ code, ...(file ? { file } : {}), detail });
  function capture(file, kind, pinned = true) {
    const key = kind + ':' + file;
    if (evidence.has(key)) return evidence.get(key);
    try {
      const text = read(file), sha256 = hash(text);
      const item = { repository: 'vital-web', file, kind, sha256, execution: 'not_run', ...(pinned ? { reviewedSha256: reviewedHashes[file] ?? null } : {}) };
      evidence.set(key, item);
      if (pinned && !reviewedHashes[file]) issue('SOURCE_NOT_REVIEWED', file, 'No reviewed source fingerprint.');
      else if (pinned && reviewedHashes[file] !== sha256) issue('REVIEW_SOURCE_CHANGED', file, 'Re-review this file before accepting static evidence.');
      return item;
    } catch (error) { issue('EVIDENCE_MISSING', file, String(error.message)); return null; }
  }
  const path = route?.path, suppliedMethods = route?.methods;
  const result = { reviewed: false, reviewType: 'static_source_review', parityStatus: 'not_verified', runtimeEvidence: [],
    caller: null, authentication: null, targetOwner: null, requiredRole: null, requestDto: null, responseDto: null,
    cookies: null, bodyLimit: null, timeout: null, methods: [], evidence: [], gates };
  if (typeof path !== 'string' || !path.startsWith('/') || /[?#\\]|(?:^|\/)\.\.(?:\/|$)/.test(path)
    || !Array.isArray(suppliedMethods) || !suppliedMethods.length || new Set(suppliedMethods).size !== suppliedMethods.length) {
    issue('ROUTE_INPUT_INVALID', null, 'A canonical inventory path and unique exported methods are required.'); return result;
  }
  const source = 'app' + path + '/route.ts';
  if (route.source !== source) issue('ROUTE_SOURCE_MISMATCH', route.source, 'Expected ' + source);
  const wrapper = capture(source, 'route_wrapper');
  if (!route.sourceSha256 || wrapper?.sha256 !== route.sourceSha256) issue('ROUTE_SOURCE_HASH_MISMATCH', source, 'Inventory fingerprint does not match the current wrapper.');
  for (const method of suppliedMethods) {
    const rule = rules.get(method + ' ' + path);
    if (!methods.has(method) || !rule) { issue('ROUTE_UNREVIEWED', source, method + ' ' + path + ' has no explicit reviewed rule.'); continue; }
    const family = families[rule.family], dispatch = rule.dispatch ?? family.dispatch;
    const before = gates.length;
    let entry, binding;
    try {
      entry = handler(source, method, read);
      for (const file of entry.chain) capture(file, 'handler_source');
      if (dispatch && !calls(entry.node).includes(dispatch)) issue('WRAPPER_DISPATCH_MISMATCH', entry.file, method + ' does not call ' + dispatch);
      if (dispatch) {
        binding = dispatchBinding(entry, dispatch);
        if (!binding?.file) issue('DISPATCH_BINDING_UNREVIEWED', entry.file, 'Cannot resolve the called symbol to a reviewed local file.');
        else capture(binding.file, 'dispatch_implementation');
      }
      if (rule.family === 'retired' && (!entry.node.getText().includes('retired') || !entry.node.getText().includes('410')))
        issue('RETIRED_CONTRACT_CHANGED', entry.file, 'Expected unconditional retired410 response.');
      if (rule.family === 'worker' && !entry.node.getText().includes('EDA_MAINTENANCE_WORKER_OWNED')) issue('WORKER_CONTRACT_CHANGED', entry.file, 'Maintenance must remain explicitly unavailable.');
    } catch (error) { issue('HANDLER_UNREVIEWED', source, String(error.message)); }
    const files = [...new Set(['proxy.ts', 'lib/env.ts', 'lib/route-access.ts', 'lib/eda/mode-policy.ts', ...(family.entry ? [family.entry] : []), ...(binding?.file ? [binding.file] : []), ...(family.files ?? []),
      ...(rule.family !== 'retired' && rule.family !== 'worker' && !['address', 'e2e', 'readiness'].includes(rule.family) ? ['lib/auth.ts', 'lib/cookies.ts'] : []),
      ...(['patientRatings', 'slotBatch', 'revisions', 'notifications', 'appointment', 'extras', 'completion', 'payment', 'records', 'recordsIntegration', 'video', 'messaging', 'stream', 'qr', 'portal', 'profile', 'registration', 'export'].includes(rule.family)
        ? ['lib/eda/transport.ts', 'lib/eda/mode-policy.ts', 'lib/eda/candidate.ts', 'lib/eda/request-body.ts'] : []),
      ...(family.policy ? [family.policy[0]] : [])])];
    const facts = { validators: [], statuses: [], errors: [], cookies: [], dependencies: [] };
    for (const file of files) {
      if (!capture(file, 'implementation')) continue;
      const extracted = snippets(file, read(file));
      for (const key of Object.keys(facts)) facts[key].push(...extracted[key]);
    }
    if (entry) {
      const extracted = snippets(entry.file, entry.node.getText());
      // Handler snippet line numbers are relative to its body; preserve the offset.
      const offset = entry.tree.getLineAndCharacterOfPosition(entry.node.getStart(entry.tree)).line;
      for (const key of Object.keys(facts)) facts[key].push(...extracted[key].map(item => ({ ...item, line: item.line + offset })));
    }
    let dispatchPolicy = null;
    if (family.policy) {
      try {
        const [file, symbol] = family.policy;
        // opqrst intentionally uses extras, not recordsRoute or appointmentRoute.
        dispatchPolicy = rule.family === 'extras' && path.endsWith('/opqrst')
          ? { file: family.entry, symbol: 'targetAppointmentExtras', verifiedBy: 'reviewed handler regex and method branch', examples: examples(path) }
          : { file, symbol, probes: policyProbe(file, symbol, examples(path), method, read) };
        if (dispatchPolicy.probes?.some(probe => !probe.accepted)) issue('DISPATCH_POLICY_MISMATCH', file, 'Actual public routing table rejects a reviewed method/path.');
      } catch (error) { issue('DISPATCH_POLICY_UNREVIEWED', family.policy[0], String(error.message)); }
    }
    for (const test of [...(family.tests ?? []), 'eda-ingress-policy.test.ts']) capture('tests/' + test, 'test_source_reference');
    let frontDoor;
    try {
      const environment = Object.fromEntries(['VITAL_EDA_ENABLED', 'VITAL_EDA_APPOINTMENT_ENABLED', 'VITAL_EDA_COMPLETION_ENABLED', 'VITAL_EDA_PAYMENT_ENABLED',
        'VITAL_EDA_RECORDS_ENABLED', 'VITAL_EDA_VIDEO_ENABLED', 'VITAL_EDA_MESSAGING_ENABLED', 'VITAL_EDA_MESSAGE_HOLDS_ENABLED', 'VITAL_EDA_SSE_ENABLED', 'VITAL_EDA_PROFILE_QR_ENABLED','VITAL_AI_ENABLED','VITAL_AI_PATIENT_ENABLED','VITAL_AI_SANDBOX_ENABLED','VITAL_AI_ANALYTICS_ENABLED'].map(name => [name, 'true']));
      environment.VITAL_PAYMONGO_WEBHOOK_ENABLED = 'true';environment.VITAL_MAYA_WEBHOOK_ENABLED='true';environment.VITAL_XENDIT_WEBHOOK_ENABLED='true';
      environment.VITAL_TRACE_DISPUTES_ENABLED = 'true';
      const ingress = rule.family === 'readiness' ? null : ingressProbe(examples(path), method, read, environment);
      frontDoor = rule.family === 'readiness'
        ? { file: source, review: 'static direct-probe classification; not a browser route or deployment claim',
            condition: 'Gateway shared secret at Web; verified mTLS from Web to Services', probes: [], contractRoute: false,
            targetModeAccepted: null, ownerFlagChecks: [], deniedStatus: 503, deniedCode: 'not_ready' }
        : { file: 'proxy.ts', review: 'static all-owner-flags-enabled probe; not a request or deployed configuration',
            condition: ingress.condition, probes: ingress.probes, contractRoute: ingress.probes.every(probe => probe.contractRoute),
            targetModeAccepted: ingress.probes.every(probe => !probe.ingressGuardBlocked),
            ownerFlagChecks: !['portal', 'recordsIntegration', 'patientDispute', 'traceDisputeCallback'].includes(rule.family) || method !== 'POST' ? []
              : [...family.flags.filter(flag => flag !== 'VITAL_EDA_ENABLED'),
                ...(rule.family === 'patientDispute' ? ['VITAL_TRACE_DISPUTES_ENABLED'] : [])].map(disabledFlag => ({ disabledFlag,
                probes: ingressProbe(examples(path), method, read, { ...environment, [disabledFlag]: 'false' }).probes })),
            deniedStatus: 503, deniedCode: 'EDA_LEGACY_OWNER_DISABLED' };
    } catch (error) { issue('FRONT_DOOR_POLICY_UNREVIEWED', 'proxy.ts', String(error.message)); }
    const internal = ['export', 'readiness', 'traceDisputeCallback'].includes(rule.family) || path.startsWith('/internal/users/');
    const foreign = ['portal', 'recordsIntegration'].includes(rule.family);
    const publicRoute = rule.family === 'address' || rule.family === 'registration' || rule.family === 'auth' && !/\/me\/|\/password\/change$|\/picture$|\/credentials$/.test(path);
    const bearerOnly = ['/api/auth/me/password', '/api/auth/password/change'].includes(path);
    const authentication = rule.family==='xenditWebhook'?'Xendit callback token verified by Services after signed mTLS relay':rule.family==='mayaRetired'?'Public retirement response; no credentials or provider calls':rule.family==='mayaWebhook'?'Ingress secret at Web and signed mTLS service relay; notifications require authoritative Maya retrieval':rule.family === 'paymongoWebhook' ? 'PayMongo sandbox signature verified by Services after signed mTLS relay'
      : rule.family === 'traceDisputeCallback' ? 'Gateway shared secret and target-specific adapter key; signed service actor over Web mTLS'
      : rule.family === 'readiness' ? 'Constant-time X-Gateway-Secret check at Web; verified mTLS to Services; no user or actor assertion'
      : foreign ? 'Gateway-secret validated X-User-* source and source expiry; signed scoped Services delegation; no local-role impersonation'
      : internal ? 'directional internal service/key before scoped signed backend request'
        : ['retired', 'worker'].includes(rule.family) ? 'no session authority claimed; explicit unavailable response'
          : rule.family === 'e2e' ? 'test-only enablement and internal caller key'
            : bearerOnly ? 'Bearer Authorization header required directly by wrapper; no cookie-bootstrap fallback'
              : publicRoute ? 'public/challenge/refresh/exchange flow as stated in requiredRole; no requireBffSession inferred'
              : 'requireBffSession: bearer or Gateway cookie bootstrap; scoped Services assertion where delegated';
    let owner = family.owner;
    if (path === '/api/auth/me') owner = method === 'PATCH' ? 'UHSE_AUTH via Gateway' : 'Auth identity plus Services Profile composition';
    if (path === '/api/admin/users') owner = method === 'PATCH' ? 'UHSE_AUTH access/lock state via Gateway' : 'Auth directory plus Services Profile membership';
    if (path === '/api/patient/profile' && method === 'PATCH') owner = 'EHR contact operation via Gateway; no Profile contact writer';
    if (rule.family === 'stream') owner = path.includes('/messages/') ? 'Services Messaging SSE' : 'Services Appointment SSE';
    const row = { method, publicPath: path, family: rule.family, targetOwner: owner,
      caller: rule.family === 'readiness' ? 'Gateway server readiness probe; not browser' : foreign ? 'Gateway-forwarded foreign portal/staff' : internal ? 'internal service, not browser' : rule.family === 'video' && path.endsWith('/callback') ? 'browser OAuth callback navigation' : 'Web browser/BFF consumer',
      authentication: rule.family === 'video' ? 'Retired endpoint; no user session or provider work' : authentication, requiredRole: rule.family==='xenditWebhook'?'Xendit test provider':rule.family==='mayaRetired'?'public retirement response only':rule.family==='mayaWebhook'?'Maya sandbox provider':rule.family === 'video' ? 'public retirement response only' : rule.family === 'paymongoWebhook' ? 'PayMongo sandbox provider' : roleFor(path, method, rule.family),
      dispatch: { wrapper: source, handlerSource: entry?.file ?? null, implementation: binding?.file ?? null, symbol: dispatch ?? 'local explicit response', policy: dispatchPolicy, frontDoor },
      requestDto: { summary: requestDetails[path] ?? family.request, staticValidatorReferences: facts.validators, note: 'References include shared family branches, not proof every branch runs for this method.' },
      responseDto: { summary: family.response, schemaFiles: files.filter(file => /dto|composition|compatibility/.test(file)) },
      status: { documentedFamilyBranches: family.statuses, sourceExpressions: facts.statuses, exhaustive: false },
      cookies: { policy: foreign || internal || ['retired', 'worker', 'address', 'e2e', 'readiness'].includes(rule.family) ? 'No session-cookie behavior inferred; inspect explicit source references.'
        : rule.family === 'video' ? 'Expires HttpOnly SameSite=Lax vital_google_meet_oauth binding cookie; no session or OAuth calls'
          : path === '/api/auth/logout' ? 'Clear refresh/access/activity, Meet binding and EHR verified-session cookies even if upstream logout fails'
            : 'attachBffSessionHeaders/upstream-cookie behavior is branch-specific; no access-token cookie persistence inferred', sourceReferences: facts.cookies },
      errors: { policy: 'Preserve explicit wrapper/BFF status mapping; typed decoder failures fail closed. Listed codes include shared branches.', sourceReferences: facts.errors },
      dependencies: { owners: family.deps, privatePathReferences: facts.dependencies, note: 'Private version1 page envelopes are not a browser contract change; runtime/private-page acceptance is not established here.' },
      gates: { featureFlags: [...family.flags, ...(rule.family==='appointment'&&path.includes('/ehr/')?['VITAL_EHR_LIFECYCLE_ENABLED']:[]), ...(rule.family === 'patientDispute' && method === 'POST' ? ['VITAL_TRACE_DISPUTES_ENABLED'] : []),
        ...(rule.family === 'messaging' && path.startsWith('/api/admin/') ? ['VITAL_EDA_MESSAGE_HOLDS_ENABLED'] : []),
        ...(rule.family === 'stream' ? [path.includes('/messages/') ? 'VITAL_EDA_MESSAGING_ENABLED' : 'VITAL_EDA_APPOINTMENT_ENABLED'] : []),
        ...(rule.family === 'completion' && path === '/api/patient/dashboard' ? ['VITAL_EDA_APPOINTMENT_ENABLED'] : [])],
        frontDoor: rule.family === 'readiness' ? 'not_applicable; internal Gateway readiness endpoint, not browser proxy admission'
          : frontDoor?.targetModeAccepted === false ? 'blocked_in_target_mode_even_with_owner_flags_enabled; review proxy before claiming route availability' : 'static routing admission only; live authorization not established',
        runtimeParity: 'unverified; coordinated Gateway/Auth/backend/provider/UI acceptance required' },
      bodyLimit: ['retired', 'worker', 'address', 'readiness'].includes(rule.family) ? 'not applicable' : rule.family === 'qr' && method === 'POST' ? '5MiB image; +64KiB envelope; readProfileQrUpload'
        : rule.family === 'traceDisputeCallback' || (rule.family === 'patientDispute' && method === 'POST')
          ? path.endsWith('/dispute-evidence') ? '14 MiB JSON evidence envelope' : '64 KiB JSON envelope'
        : rule.family === 'records' && path === '/api/patient/files' && method === 'POST' ? '10MiB file; 11MiB multipart envelope; readRecordsUpload'
          : facts.validators.some(item => item.source.startsWith('readProfileBody')) ? 'readProfileBody default65536 bytes; explicit call overrides are evidenced; not a global route limit'
            : 'not established for every wrapper branch; inspect request reader and upstream limits',
      timeout: rule.family === 'readiness' ? { policy: '3.5s readiness exchange timeout; response limited to 128 bytes; not an end-to-end SLA', establishedEndToEnd: false }
        : { policy: 'Services transport default15000ms configurable100..30000; body reader default15000ms, upload10000ms; not an end-to-end route SLA', establishedEndToEnd: false },
      reviewed: gates.length === before, parityStatus: 'not_verified', runtimeEvidence: [] };
    result.methods.push(row);
  }
  // A removed method must not silently disappear from a formerly reviewed route.
  const expected = [...rules.keys()].filter(key => key.endsWith(' ' + path)).map(key => key.split(' ')[0]).sort();
  if (JSON.stringify([...suppliedMethods].sort()) !== JSON.stringify(expected)) issue('METHOD_SET_CHANGED', source, 'Reviewed exported methods: ' + expected.join(','));
  result.evidence = [...evidence.values()];
  try {
    result.callerAndTestReferences = routeReferences(path, root, read);
    for (const row of result.methods) row.callerAndTestEvidence = {
      scope: 'path reference only; HTTP method and exercised behavior are not inferred from a string match',
      directReferences: result.callerAndTestReferences.map(item => ({ file: item.file, sha256: item.sha256, kind: item.kind })),
      discovery: 'process-local file catalog; restart inventory after caller source changes; not an exhaustive call graph',
      acceptance: 'not_executed',
    };
  } catch (error) { issue('CALLER_REFERENCE_SCAN_INCOMPLETE', null, String(error.message)); }
  result.reviewed = gates.length === 0 && result.methods.length === suppliedMethods.length;
  for (const field of ['caller', 'authentication', 'targetOwner', 'requiredRole', 'requestDto', 'responseDto', 'cookies', 'bodyLimit', 'timeout'])
    result[field] = result.methods.length === 1 ? result.methods[0][field] : Object.fromEntries(result.methods.map(row => [row.method, row[field]]));
  result.remainingGates = ['runtime_route_parity_not_executed', 'Web_UI_journey_acceptance_not_executed', 'provider_and_database_acceptance_not_executed'];
  if (result.methods.some(row => row.dispatch.frontDoor?.targetModeAccepted === false)) result.remainingGates.push('front_door_blocks_target_mode_route');
  result.evidenceSemantics = 'Source references and hashes only. Test source existence is not a passing test result. No production handlers or Web tests are executed.';
  return result;
}
