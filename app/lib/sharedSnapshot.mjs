const pools = globalThis.__GAMEHOUSE_SHARED_SNAPSHOTS__ ||= new WeakMap();

// Browser streams reconnect during deployment. Keep their database listener
// across that short gap so reconnecting does not rerun the Firestore query.
export function createSnapshotPool({ idleMs = 90000, schedule = setTimeout, cancel = clearTimeout, defer = queueMicrotask } = {}) {
  const entries = new Map();
  return function subscribe(key, start, next, failure = () => {}) {
    let entry = entries.get(key), fresh = false;
    if (!entry) { entry = { subscribers: new Set(), hasSnapshot: false, snapshot: undefined, stop: undefined, timer: undefined }; entries.set(key, entry); fresh = true; }
    cancel(entry.timer); entry.timer = undefined;
    const subscriber = { next, failure }; let active = true;
    const unsubscribe = () => {
      if (!active) return; active = false; entry.subscribers.delete(subscriber);
      if (!entry.subscribers.size && entries.get(key) === entry) {
        entry.timer = schedule(() => { if (entry.subscribers.size || entries.get(key) !== entry) return; entries.delete(key); entry.stop?.(); }, idleMs);
        entry.timer?.unref?.();
      }
    };
    const deliver = snapshot => {
      if (!active) return;
      try { next(snapshot); } catch (cause) { unsubscribe(); failure(cause); }
    };
    subscriber.deliver = deliver; entry.subscribers.add(subscriber);
    if (entry.hasSnapshot) defer(() => deliver(entry.snapshot));
    if (fresh) {
      const fail = cause => {
        if (entries.get(key) !== entry) return;
        entries.delete(key); cancel(entry.timer); entry.stop?.();
        const listeners = [...entry.subscribers]; entry.subscribers.clear();
        for (const listener of listeners) listener.failure(cause);
      };
      try {
        const stop = start(snapshot => {
          if (entries.get(key) !== entry) return;
          entry.snapshot = snapshot; entry.hasSnapshot = true;
          for (const listener of [...entry.subscribers]) listener.deliver(snapshot);
        }, fail);
        entry.stop = stop;
        if (entries.get(key) !== entry) stop?.();
      } catch (cause) { fail(cause); }
    }
    return unsubscribe;
  };
}

export function sharedSnapshot(source, key, next, failure) {
  const store = source.firestore;
  if (!store || !key) throw Error('SHARED_SNAPSHOT_KEY_REQUIRED');
  let subscribe = pools.get(store);
  if (!subscribe) { subscribe = createSnapshotPool(); pools.set(store, subscribe); }
  return subscribe(key, (change, failed) => source.onSnapshot(change, failed), next, failure);
}
