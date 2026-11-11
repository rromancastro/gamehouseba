// Authenticated streams reconnect periodically so deployments can drain.
export function listenBookingStatuses(user, range, next, failure) {
  const controller = new AbortController(); let timer, active = true;
  const connect = async () => {
    try {
      const token = await user.getIdToken();
      const response = await fetch('/api/admin/booking-status?' + new URLSearchParams({ ...range, stream: 'true' }), {
        headers: { Authorization: `Bearer ${token}` }, signal: controller.signal, cache: 'no-store',
      });
      if (!response.ok || !response.body) throw Error('No se pudieron sincronizar los estados de las reservas.');
      const reader = response.body.getReader(), decoder = new TextDecoder(); let buffer = '';
      while (active) {
        const { done, value } = await reader.read(); if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let end;
        while ((end = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, end); buffer = buffer.slice(end + 1);
          if (!line.trim()) continue;
          const payload = JSON.parse(line); if (payload.error) throw Error(payload.error);
          if (Array.isArray(payload.items)) next(payload.items);
        }
      }
    } catch (cause) { if (active && cause.name !== 'AbortError') failure(cause); }
    finally { if (active) timer = setTimeout(connect, 1500); }
  };
  connect(); return () => { active = false; clearTimeout(timer); controller.abort(); };
}
