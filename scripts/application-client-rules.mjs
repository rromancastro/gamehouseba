import nextEnv from '@next/env';
import { cert, initializeApp } from 'firebase-admin/app';
import { getSecurityRules } from 'firebase-admin/security-rules';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { DATA_CONTROL_PATH } from '../app/lib/applicationDataModel.mjs';

const fail = code => { throw Object.assign(Error(code), { code }); };
const digest = content => createHash('sha256').update(content.replace(/\r/g, '').trim()).digest('hex');
let native;
try {
  const [command, ...extra] = process.argv.slice(2); if (!['prepare', 'publish', 'status'].includes(command) || extra.length) fail('INVALID_RULES_COMMAND');
  nextEnv.loadEnvConfig(process.cwd()); if (process.env.FIRESTORE_EMULATOR_HOST) fail('EMULATOR_NOT_ALLOWED');
  const account = process.env.FIREBASE_SERVICE_ACCOUNT_KEY ? JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY) : { projectId: process.env.FIREBASE_PROJECT_ID, clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n') };
  const projectId = account.project_id || account.projectId; if (projectId !== 'game-house-5c6ee') fail('UNEXPECTED_FIREBASE_PROJECT');
  const app = initializeApp({ credential: cert(account), projectId }, 'application-client-rules'); native = getFirestore(app);
  const service = getSecurityRules(app), source = await readFile(new URL('../database/firestore-client-locked.rules', import.meta.url), 'utf8');
  const expected = digest(source), controlRef = native.doc(DATA_CONTROL_PATH), control = await controlRef.get();
  if (!control.exists || !['firestore', 'mysql'].includes(control.get('authority'))) fail('DATA_CONTROL_NOT_INITIALIZED');
  const current = await service.getFirestoreRuleset();
  const locked = current.source.length === 1 && current.source[0].name === 'firestore.rules' && digest(current.source[0].content) === expected;
  if (command === 'status') {
    console.log(JSON.stringify({ locked, ruleset: current.name, observedLockedAt: control.get('clientRulesLockedAt')?.toDate().toISOString() || null, authority: control.get('authority') }));
  } else {
    if (control.get('authority') !== 'firestore') fail('SOURCE_ALREADY_SQL');
    const response = await fetch('https://gamehouseba.com/api/admin/booking-status', { signal: AbortSignal.timeout(15000), cache: 'no-store' }); await response.body?.cancel();
    if (response.status !== 401) fail('COMPATIBLE_PUBLIC_VERSION_NOT_VERIFIED');
    await mkdir('.env.audit', { recursive: true, mode: 0o700 });
    const backup = '.env.audit/application-rules-before-' + Date.now() + '.json';
    await writeFile(backup, JSON.stringify({ projectId, name: current.name, source: current.source, checkedAt: new Date().toISOString() }, null, 2), { flag: 'wx', mode: 0o600 });
    if (command === 'publish') {
      if (!locked) await service.releaseFirestoreRulesetFromSource(source);
      const after = await service.getFirestoreRuleset();
      if (after.source.length !== 1 || digest(after.source[0].content) !== expected) fail('PUBLISHED_RULES_NOT_VERIFIED');
      await native.runTransaction(async tx => {
        const latest = await tx.get(controlRef);
        if (latest.get('authority') !== 'firestore') fail('AUTHORITY_CHANGED');
        if (latest.get('clientRulesHash') === expected && latest.get('clientRulesLockedAt')) return;
        tx.update(controlRef, { clientRulesHash: expected, clientRulesLockedAt: FieldValue.serverTimestamp() });
      });
      const recorded = await controlRef.get();
      console.log(JSON.stringify({ published: true, verified: true, ruleset: after.name, backup, observedLockedAt: recorded.get('clientRulesLockedAt').toDate().toISOString(), serverAuthority: 'firestore' }));
    } else console.log(JSON.stringify({ prepared: true, published: false, alreadyLocked: locked, backup, proposedFile: 'database/firestore-client-locked.rules' }));
  }
} catch (cause) { console.error('Reglas de clientes detenidas (' + (cause.code || (/^[A-Z_]+$/.test(cause.message) ? cause.message : 'CLIENT_RULES_FAILED')) + ').'); process.exitCode = 1; }
finally { await native?.terminate(); }
