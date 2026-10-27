import { getDashboardUser } from '@/app/lib/dashboardSession';
import { getRevisionMonitor } from '@/app/lib/dashboard/realtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req) {
  if (!await getDashboardUser()) return Response.json({error:'No autorizado.'}, {status:401});
  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      let closed = false, last, unsubscribe, heartbeat, expiry;
      const send = text => { if (!closed) controller.enqueue(encoder.encode(text)); };
      cleanup = () => {
        if (closed) return;
        closed = true; unsubscribe?.(); clearInterval(heartbeat); clearTimeout(expiry);
        req.signal.removeEventListener('abort', close);
      };
      const close = () => { cleanup(); try {controller.close();} catch {} };
      req.signal.addEventListener('abort',close,{once:true});
      if (req.signal.aborted) {close(); return;}
      send('retry: 5000\n\n');
      unsubscribe = getRevisionMonitor().subscribe(revision => {
        if (revision === last) return;
        last = revision;
        send('event: revision\nid: ' + revision + '\ndata: ' + JSON.stringify({revision}) + '\n\n');
      }, () => send('event: unavailable\ndata: {}\n\n'));
      heartbeat = setInterval(() => send(': keep-alive\n\n'),15000);
      // Reconnect periodically to revalidate the session and revocation.
      expiry = setTimeout(close,55000);
    },
    cancel() {cleanup();},
  });
  return new Response(stream, {headers:{
    'Content-Type':'text/event-stream; charset=utf-8',
    'Cache-Control':'private, no-store, no-transform',
    'X-Accel-Buffering':'no',
    'Vary':'Cookie',
  }});
}
