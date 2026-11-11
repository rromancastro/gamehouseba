import { readFile, writeFile } from 'node:fs/promises';
import { createMockUserToken } from '@firebase/util';
import { APPLICATION_ROOTS } from '../app/lib/applicationDataModel.mjs';

const host = 'http://127.0.0.1:8087', project = 'demo-gamehouse-journal';
const root = `/v1/projects/${project}/databases/(default)/documents`;
async function request(route, method, body, token) {
  return fetch(host + route, { method, signal: AbortSignal.timeout(10000), headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
try {
  if (process.argv.length !== 2) throw Error('NO_ARGUMENTS_ALLOWED');
  const source = await readFile(new URL('../database/firestore-client-locked.rules', import.meta.url), 'utf8');
  const loaded = await request(`/emulator/v1/projects/${project}:securityRules`, 'PUT', { rules: { files: [{ name: 'firestore.rules', content: source }] } }, 'owner');
  if (!loaded.ok) throw Error('RULES_LOAD_FAILED'); await loaded.body?.cancel();
  let checked = 0;
  for (const collection of [...APPLICATION_ROOTS, 'precios', 'codigos_descuentos', 'site-settings', 'data-migration-control', 'application-change-journal']) {
    const route = root + '/' + collection + '/rules-test', fields = { fields: { fixture: { booleanValue: true } } };
    const seed = await request(route, 'PATCH', fields, 'owner'); if (!seed.ok) throw Error('SERVER_ACCESS_FAILED'); await seed.body?.cancel();
    for (const email of [null, 'gamehouse@gmail.com', 'person@staff.example']) {
      const token = email && createMockUserToken({ sub: 'rules-test', email }, project);
      for (const [method, endpoint, body] of [['GET', route], ['GET', root + '/' + collection], ['PATCH', route, fields], ['DELETE', route]]) {
        const response = await request(endpoint, method, body, token); if (response.status !== 403) throw Error('CLIENT_ACCESS_WAS_ALLOWED'); await response.body?.cancel(); checked++;
      }
    }
  }
  const report = { checkedAt: new Date().toISOString(), project, endpoint: host, tests: checked, serverAccessVerified: true, productionWrites: 0 };
  await writeFile('.env.audit/application-client-rules-verification.json', JSON.stringify(report, null, 2), { mode: 0o600 }); console.log(JSON.stringify(report));
} catch (cause) { console.error('Reglas locales detenidas (' + (/^[A-Z_]+$/.test(cause.message) ? cause.message : 'RULES_CHECK_FAILED') + ').'); process.exitCode = 1; }
