import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const fail = code => { throw new Error(code); };
const fingerprint = source => createHash('sha256').update(JSON.stringify(source)).digest('hex');
const planFile = '.env.audit/site-content-rules-cutover.json';

export function frozenRules(source) {
  if (!Array.isArray(source) || source.length !== 1 || source[0].name !== 'firestore.rules') fail('UNEXPECTED_RULES_SOURCE');
  let content = source[0].content;
  for (const [collection, id, methods] of [['precios', 'precioId', 'update, create, delete'], ['codigos_descuentos', 'codigoId', 'write']]) {
    const before = `match /${collection}/{${id}} {\n      allow read: if true;\n      allow ${methods}: if isAdmin();\n    }`;
    if (content.split(before).length !== 2) fail('RULES_BASELINE_CHANGED');
    content = content.replace(before, before.replace(`allow ${methods}: if isAdmin();`, `allow ${methods}: if false;`));
  }
  return [{ ...source[0], content }];
}
export function rulesTests(frozen) {
  const tests = [];
  const auths = [null, { uid: 'migration-test', token: { email: 'gamehouse@gmail.com' } }, { uid: 'migration-test', token: { email: 'a@staff.example' } }, { uid: 'migration-test', token: { email: 'other@example.com' } }];
  const add = (collection, method, auth, allowed) => tests.push({ expectation: allowed ? 'ALLOW' : 'DENY', request: { path: `/databases/(default)/documents/${collection}/migration-rules-test`, method, auth } });
  for (let i = 0; i < auths.length; i++) {
    const auth = auths[i], admin = i === 1 || i === 2;
    for (const collection of ['precios', 'codigos_descuentos']) {
      add(collection, 'get', auth, true);
      for (const method of ['create', 'update', 'delete']) add(collection, method, auth, !frozen && admin);
    }
    for (const method of ['get', 'delete']) add('gift-cards', method, auth, admin);
    for (const method of ['create', 'update']) add('gift-cards', method, auth, false);
    for (const method of ['get', 'create', 'update', 'delete']) add('reservas-admin-status', method, auth, !!auth);
    for (const method of ['get', 'create', 'update', 'delete']) add('site-settings', method, auth, false);
  }
  return tests;
}
async function services() {
  const [{ default: nextEnv }, { cert, initializeApp }, { getSecurityRules }] = await Promise.all([import('@next/env'), import('firebase-admin/app'), import('firebase-admin/security-rules')]);
  nextEnv.loadEnvConfig(process.cwd(), undefined, { info() {}, error() {} });
  const account = process.env.FIREBASE_SERVICE_ACCOUNT_KEY ? JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY) : {
    projectId: process.env.FIREBASE_PROJECT_ID, clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
  };
  const credential = cert(account), projectId = account.project_id || account.projectId;
  const rules = getSecurityRules(initializeApp({ credential, projectId }, 'site-content-cutover'));
  async function test(source, frozen) {
    const { access_token: token } = await credential.getAccessToken();
    const testCases = rulesTests(frozen);
    const response = await fetch(`https://firebaserules.googleapis.com/v1/projects/${encodeURIComponent(projectId)}:test`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: { files: source }, testSuite: { testCases } }), signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) {
      const report = await response.json().catch(() => ({}));
      await writeFile('.env.audit/site-content-rules-test-failure.json', JSON.stringify({ status: response.status, error: report.error }, null, 2), { mode: 0o600 });
      fail('RULES_TEST_API_FAILED');
    }
    const report = await response.json();
    if (report.issues?.some(issue => issue.severity === 'ERROR') || report.testResults?.length !== testCases.length || report.testResults.some(result => result.state !== 'SUCCESS')) {
      // Keep diagnostics private; never print raw requests or credentials.
      await writeFile('.env.audit/site-content-rules-test-failure.json', JSON.stringify(report, null, 2), { mode: 0o600 });
      fail('RULES_TEST_FAILED');
    }
    return testCases.length;
  }
  return { projectId, rules, test };
}
async function main(args) {
  if (args.length !== 1 || !['prepare', 'test', 'apply', 'adopt', 'status', 'restore'].includes(args[0])) fail('INVALID_ARGUMENTS');
  await mkdir('.env.audit', { recursive: true, mode: 0o700 });
  const { projectId, rules, test } = await services(), current = await rules.getFirestoreRuleset();
  if (args[0] === 'prepare') {
    const source = current.source.map(file => ({ name: file.name, content: file.content }));
    const frozen = frozenRules(source);
    await writeFile(planFile, JSON.stringify({ projectId, originalName: current.name, original: source, originalHash: fingerprint(source), frozen, frozenHash: fingerprint(frozen), preparedAt: new Date().toISOString(), phase: 'prepared' }, null, 2), { mode: 0o600, flag: 'wx' });
    await writeFile('.env.audit/site-content-original.rules', source[0].content, { mode: 0o600, flag: 'wx' });
    await writeFile('.env.audit/site-content-frozen.rules', frozen[0].content, { mode: 0o600, flag: 'wx' });
    console.log(JSON.stringify({ prepared: true, published: false }));
    return;
  }
  const plan = JSON.parse(await readFile(planFile, 'utf8'));
  const source = current.source.map(file => ({ name: file.name, content: file.content }));
  if (plan.projectId !== projectId || fingerprint(plan.original) !== plan.originalHash || fingerprint(frozenRules(plan.original)) !== plan.frozenHash || fingerprint(plan.frozen) !== plan.frozenHash) fail('RULES_PLAN_INVALID');
  if (args[0] === 'test') {
    const tests = await test(plan.original, false) + await test(plan.frozen, true);
    console.log(JSON.stringify({ tests, published: false })); return;
  }
  if (args[0] === 'status') {
    console.log(JSON.stringify({ phase: plan.phase, currentIsOriginal: current.name === plan.originalName && fingerprint(source) === plan.originalHash, currentIsFrozen: current.name === plan.frozenName && fingerprint(source) === plan.frozenHash, appliedAt: plan.appliedAt }));
    return;
  }
  if (args[0] === 'adopt') {
    // Verify a release published by the owner in Firebase Console, without
    // requesting broader IAM permissions for the application credential.
    if (plan.phase !== 'prepared' || current.name === plan.originalName || fingerprint(source) !== plan.frozenHash) fail('MANUAL_RELEASE_MISMATCH');
    plan.frozenName = current.name; plan.phase = 'frozen'; plan.appliedAt = new Date().toISOString();
  } else if (args[0] === 'apply') {
    if (plan.phase !== 'prepared' || current.name !== plan.originalName || fingerprint(source) !== plan.originalHash) fail('RULES_CHANGED_SINCE_PREPARE');
    await test(plan.frozen, true);
    const created = await rules.createRuleset(rules.createRulesFileFromSource(plan.frozen[0].name, plan.frozen[0].content));
    // Persist the new name before release, so an interrupted call can be audited.
    plan.frozenName = created.name;
    await writeFile(planFile, JSON.stringify(plan, null, 2), { mode: 0o600 });
    const beforeRelease = await rules.getFirestoreRuleset();
    if (beforeRelease.name !== plan.originalName) fail('RULES_CHANGED_BEFORE_RELEASE');
    await rules.releaseFirestoreRuleset(created);
    const after = await rules.getFirestoreRuleset();
    if (after.name !== created.name || fingerprint(after.source.map(file => ({ name: file.name, content: file.content }))) !== plan.frozenHash) fail('RULES_RELEASE_UNVERIFIED');
    plan.phase = 'frozen'; plan.appliedAt = new Date().toISOString();
  } else {
    // The operator must first keep SQL edits closed and route back to Firestore.
    if (current.name !== plan.frozenName || fingerprint(source) !== plan.frozenHash) fail('RULES_CHANGED_SINCE_FREEZE');
    await rules.releaseFirestoreRuleset(plan.originalName);
    if ((await rules.getFirestoreRuleset()).name !== plan.originalName) fail('RULES_RESTORE_UNVERIFIED');
    plan.phase = 'restored';
  }
  await writeFile(planFile, JSON.stringify(plan, null, 2), { mode: 0o600 });
  console.log(JSON.stringify({ phase: plan.phase, appliedAt: plan.appliedAt }));
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main(process.argv.slice(2)).catch(error => {
    console.error('Operacion de reglas detenida (' + (/^[A-Z_]+$/.test(error.message) ? error.message : 'RULES_FAILED') + ').');
    process.exitCode = 1;
  });
}
