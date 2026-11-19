import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore, disableNetwork, doc, getDocFromCache, terminate } from 'firebase/firestore';

test('Firebase Auth and Firestore initialize with the corrected gRPC dependency while offline', async () => {
  const require = createRequire(import.meta.url);
  const firebaseRequire = createRequire(require.resolve('firebase/firestore'));
  const firestoreRequire = createRequire(firebaseRequire.resolve('@firebase/firestore'));
  const grpc = firestoreRequire('@grpc/grpc-js');
  assert.equal(firestoreRequire('@grpc/grpc-js/package.json').version, '1.14.5');
  const client = new grpc.Client('localhost:1', grpc.credentials.createInsecure());
  assert.equal(client.getChannel().getTarget(), 'dns:localhost:1');
  client.close();

  const app = initializeApp({ apiKey: 'test-api-key', projectId: 'demo-security-offline', appId: 'test-app-id' }, 'security-offline');
  const firestore = getFirestore(app);
  try {
    assert.equal(getAuth(app).currentUser, null);
    await disableNetwork(firestore);
    const reference = doc(firestore, 'security-checks', 'offline');
    assert.equal(reference.path, 'security-checks/offline');
    await assert.rejects(getDocFromCache(reference), error => error.code === 'unavailable');
  } finally {
    await terminate(firestore);
    await deleteApp(app);
  }
});
