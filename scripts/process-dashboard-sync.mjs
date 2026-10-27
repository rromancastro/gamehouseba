import nextEnv from "@next/env";
import { drainSyncOutbox } from "../app/lib/dashboard/syncOutbox.mjs";
nextEnv.loadEnvConfig(process.cwd());
try {
  const result = await drainSyncOutbox({ limit: 100 });
  console.log(JSON.stringify(result));
  if (result.failed) process.exitCode = 1;
} catch (error) {
  console.error(
    "No se pudo procesar la cola: " + (error.code || "SYNC_FAILED"),
  );
  process.exitCode = 1;
}
