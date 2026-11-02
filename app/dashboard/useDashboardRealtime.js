'use client';
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';

export function useDashboardRealtime(revision, enabled = true) {
  const router = useRouter();
  const rendered = useRef(String(revision));
  const requested = useRef(String(revision));
  useEffect(() => {
    rendered.current = String(revision);
    requested.current = String(revision);
  },[revision]);
  useEffect(() => {
    if (!enabled) return;
    let source, timer, latest;
    const connect = () => {
      source?.close();
      if (document.hidden) return;
      source = new EventSource('/api/admin/dashboard-events');
      source.addEventListener('revision',event => {
        try {latest = String(JSON.parse(event.data).revision);} catch {return;}
        if (!/^\d+$/.test(latest) || BigInt(latest) <= BigInt(rendered.current) || latest === requested.current) return;
        clearTimeout(timer);
        // Coalesce imports/webhook bursts into a single refresh, preserving UI state.
        timer = setTimeout(() => {
          requested.current = latest;
          router.refresh();
        },1000);
      });
      source.onerror = () => {
        // EventSource reconnects. Allow a retry if a prior page refresh failed.
        requested.current = rendered.current;
      };
    };
    const visibility = () => {clearTimeout(timer); connect();};
    connect(); document.addEventListener('visibilitychange',visibility);
    return () => {source?.close(); clearTimeout(timer); document.removeEventListener('visibilitychange',visibility);};
  },[router,enabled]);
}
