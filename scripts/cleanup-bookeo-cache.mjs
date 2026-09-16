import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
const { getAdminDb } = await import("../app/lib/firebaseAdmin.js");
const { cleanupExpiredBookeoCache } = await import("../app/lib/bookeoCache.js");
const now = Date.now();
try {
    if (!process.argv.includes("--delete")) {
        const snapshot = await getAdminDb().collection("bookeo-api-cache")
            .where("staleUntil", "<", now).count().get();
        console.log(JSON.stringify({ expired: snapshot.data().count, cutoff: now, dryRun: true }));
    } else {
        let result;
        do {
            result = await cleanupExpiredBookeoCache(now);
            console.log(JSON.stringify(result));
        } while (result.hasMore && result.deleted > 0);
    }
} catch (error) {
    console.error("Cache cleanup failed:", error.code || error.name);
    process.exitCode = 1;
} finally {
    await getAdminDb().terminate();
}
