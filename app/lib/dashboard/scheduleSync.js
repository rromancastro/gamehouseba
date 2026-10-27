import { after } from "next/server.js";
import { drainSyncOutbox } from "./syncOutbox.mjs";
export function scheduleDashboardSync() {
  try {
    after(async () => {
      try {
        await drainSyncOutbox({ limit: 20 });
      } catch (error) {
        console.warn(
          "[DASHBOARD_SYNC] MySQL no disponible. Los cambios permanecen en la cola. Codigo: " +
            (error.code || "SYNC_FAILED"),
        );
      }
    });
  } catch {
    /* CLI jobs are drained by the dedicated worker, never by an API retry. */
  }
}
