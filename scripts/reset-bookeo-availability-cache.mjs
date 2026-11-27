import nextEnv from '@next/env';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// Only derived API cache entries. Booking records, payments and settings remain
// outside the queries, including on installations using the SQL document store.
export async function resetBookeoAvailabilityCache(db, { apply = false, now = Date.now() } = {}) {
    const result = { dryRun: !apply, matched: 0, deleted: 0, skipped: 0 };
    let cursor;
    // Older SQL installations do not index namespace. Scan only this derived
    // cache collection by document ID, then select the namespaces in memory.
    const query = db.collection('bookeo-api-cache').orderBy('__name__').limit(100);
    for (;;) {
        const page = await (cursor ? query.startAfter(cursor) : query).get();
        if (page.empty) break;
        for (const document of page.docs) {
            const entry = document.data();
            if (!['slots', 'bookings'].includes(entry.namespace)) continue;
            result.matched += 1;
            if (Number(entry.createdAt || 0) > now || Number(entry.refreshLeaseUntil || 0) > now) {
                result.skipped += 1;
                continue;
            }
            if (!apply) continue;
            try {
                await document.ref.delete({ lastUpdateTime: document.updateTime });
                result.deleted += 1;
            } catch (error) {
                if (![5, 9].includes(error.code)) throw error;
                result.skipped += 1;
            }
        }
        cursor = page.docs.at(-1);
        if (page.size < 100) break;
    }
    return result;
}

export function cacheResetErrorMessage(error, env = process.env) {
    let message = [error?.code, error?.message || error?.name || 'Error desconocido'].filter(Boolean).join(': ');
    const secrets = Object.entries(env)
        .filter(([key, value]) => /(password|secret|token|api.?key|private.?key|credential|service.?account)/i.test(key) && value)
        .map(([, value]) => String(value)).sort((a, b) => b.length - a.length);
    for (const secret of secrets) message = message.split(secret).join('[REDACTED]');
    return message.replace(/[\r\n\t]+/g, ' ').slice(0, 300);
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
    if (process.argv.slice(2).some(argument => argument !== '--apply')) throw Error('Usar sin argumentos o con --apply.');
    nextEnv.loadEnvConfig(process.cwd(), false, { info() {}, error() {} });
    let db;
    try {
        const { getAdminDb } = await import('../app/lib/firebaseAdmin.js');
        db = getAdminDb();
        console.log(JSON.stringify(await resetBookeoAvailabilityCache(db, { apply: process.argv.includes('--apply') })));
    } catch (error) {
        console.error('No se pudo reiniciar la cache de Bookeo:', cacheResetErrorMessage(error));
        process.exitCode = 1;
    } finally {
        try {
            await db?.terminate();
        } catch (error) {
            console.error('No se pudo cerrar la conexion de limpieza:', cacheResetErrorMessage(error));
            process.exitCode = 1;
        }
    }
}
