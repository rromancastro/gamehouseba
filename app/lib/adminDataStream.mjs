import { sharedSnapshot } from './sharedSnapshot.mjs';

export function adminDataStream(req, query, serialize, key) {
  const encoder = new TextEncoder(); let unsubscribe, heartbeat, lifetime, closed = false, close;
  const cleanup = () => { closed = true; clearInterval(heartbeat); clearTimeout(lifetime); unsubscribe?.(); req.signal.removeEventListener('abort', close); };
  const stream = new ReadableStream({
    start(controller) {
      close = () => { if (closed) return; cleanup(); try { controller.close(); } catch {} };
      const send = payload => { if (!closed) controller.enqueue(encoder.encode(JSON.stringify(payload) + '\n')); };
      req.signal.addEventListener('abort', close, { once: true });
      if (req.signal.aborted) { close(); return; }
      unsubscribe = sharedSnapshot(query, key, snapshot => send({ items: serialize(snapshot) }), () => { send({ error: 'Se interrumpió la sincronización. Reconectando…' }); close(); });
      heartbeat = setInterval(() => send({ heartbeat: true }), 25000);
      lifetime = setTimeout(close, 55000);
    },
    cancel() { cleanup(); },
  });
  return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' } });
}
