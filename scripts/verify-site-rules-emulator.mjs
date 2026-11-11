// No .env loading, service accounts, production project IDs or configurable host.
// Run against the isolated official emulator used for this migration only.
import { readFile, writeFile } from 'node:fs/promises';
import { createMockUserToken } from '@firebase/util';
import { rulesTests, frozenRules } from './site-content-rules.mjs';

const host = 'http://127.0.0.1:8086', project = 'demo-gamehouse-restore';
const root = `/v1/projects/${project}/databases/(default)/documents`;
const fail = code => { throw new Error(code); };
async function request(route, method, body, token) {
  return fetch(host + route, { method, redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
try {
  if (process.argv.length !== 2) fail('NO_ARGUMENTS_ALLOWED');
  const plan = JSON.parse(await readFile('.env.audit/site-content-rules-cutover.json', 'utf8'));
  if (JSON.stringify(frozenRules(plan.original)) !== JSON.stringify(plan.frozen)) fail('INVALID_RULES_PROPOSAL');
  const discovery = await request(root + ':listCollectionIds', 'POST', {}, 'owner');
  if (!discovery.ok || (await discovery.json()).collectionIds?.length) fail('EMULATOR_NOT_EMPTY');
  let checked = 0;
  for (const frozen of [false, true]) {
    const rulesResponse = await request(`/emulator/v1/projects/${project}:securityRules`, 'PUT', { rules: { files: frozen ? plan.frozen : plan.original } }, 'owner');
    if (!rulesResponse.ok) fail('EMULATOR_RULES_LOAD_FAILED');
    for (const item of rulesTests(frozen)) {
      const name = item.request.path.split('/documents/')[1], document = root + '/' + name;
      const seed = { fields: { fixture: { stringValue: 'isolated-rules-test' } } };
      if (!(await request(document, 'PATCH', seed, 'owner')).ok) fail('EMULATOR_SEED_FAILED');
      let method, route = document, body;
      switch (item.request.method) {
        case 'get': method = 'GET'; break;
        case 'delete': method = 'DELETE'; break;
        case 'update': method = 'PATCH'; body = seed; break;
        case 'create':
          if (!(await request(document, 'DELETE', undefined, 'owner')).ok) fail('EMULATOR_RESET_FAILED');
          method = 'POST'; route = root + '/' + name.split('/')[0] + '?documentId=' + name.split('/')[1]; body = seed; break;
        default: fail('INVALID_TEST_METHOD');
      }
      const auth = item.request.auth, token = auth ? createMockUserToken({ sub: auth.uid, ...auth.token }, project) : undefined;
      const response = await request(route, method, body, token);
      if (item.expectation === 'ALLOW' ? !response.ok : response.status !== 403) fail(`RULES_CASE_${checked}_FAILED`);
      await response.body?.cancel(); checked++;
    }
  }
  const result = { checkedAt: new Date().toISOString(), project, endpoint: host, productionWrites: 0, tests: checked, originalAndFrozenVerified: true };
  await writeFile('.env.audit/site-content-rules-emulator-verification.json', JSON.stringify(result, null, 2), { mode: 0o600 });
  console.log(JSON.stringify(result));
} catch (error) {
  console.error('Prueba local de reglas detenida (' + (/^[A-Z_\d]+$/.test(error.message) ? error.message : 'EMULATOR_TEST_FAILED') + ').');
  process.exitCode = 1;
}
