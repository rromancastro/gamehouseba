import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';
import { isSiteNoIndex, getSiteIndexingMetadata, getSiteIndexingHeaders } from '../app/lib/siteIndexing.mjs';
import * as pricing from '../app/lib/bookingPricing.mjs';
import * as venueDetails from '../app/lib/venueDetails.js';
import * as faqSchema from '../app/lib/faqSchema.js';
import { parseEnv } from 'node:util';

async function load(file, environment, mocks) {
    const context = createContext({ process: { env: environment }, URL });
    const targetModule = new SourceTextModule(await readFile(new URL(file, import.meta.url), 'utf8'), { context });
    await targetModule.link(async (name) => {
        const values = mocks[name]; assert.ok(values, 'Missing mock ' + name);
        const dependency = new SyntheticModule(Object.keys(values), function () {
            for (const [key, value] of Object.entries(values)) this.setExport(key, value);
        }, { context });
        await dependency.link(() => {}); await dependency.evaluate(); return dependency;
    });
    await targetModule.evaluate(); return targetModule.namespace;
}

test('indexing remains unchanged unless the noindex environment flag is explicitly true', () => {
    for (const value of [undefined, '', 'false', 'TRUE', '1']) {
        const env = { SITE_NOINDEX: value };
        assert.equal(isSiteNoIndex(env), false);
        assert.deepEqual(getSiteIndexingMetadata(env), {});
        assert.deepEqual(getSiteIndexingHeaders(env), []);
    }
    assert.equal(getSiteIndexingMetadata({ SITE_NOINDEX: 'true' }).robots.index, false);
});

test('Next configuration adds noindex to every path for the trial and removes it for production', async () => {
    for (const value of ['true', 'false']) {
        const environment = { SITE_NOINDEX: value };
        const config = await load('../next.config.mjs', environment, {
            'next-intl/plugin': { default: () => (nextConfig) => nextConfig },
            './app/lib/siteIndexing.mjs': { getSiteIndexingHeaders: () => getSiteIndexingHeaders(environment) },
        });
        const headers = await config.default.headers();
        if (value === 'true') {
            assert.equal(headers[0].source, '/:path*');
            assert.equal(headers[0].headers[0].key, 'X-Robots-Tag');
            assert.equal(headers[0].headers[0].value, 'noindex, nofollow');
        } else assert.equal(headers.length, 0);
    }
});

test('public-page metadata follows the environment while admin/payment noindex remains permanent', async () => {
    for (const value of ['true', 'false']) {
        const environment = { SITE_NOINDEX: value };
        const seo = await load('../app/lib/seo.js', environment, {
            './routes': { defaultLocale: 'es', locales: ['es', 'en'], getLocalizedPathname: (path) => path },
            './publicPrices': { getPublicPricesForRender: async () => { throw Error('Unexpected database read'); } },
            './venueDetails': venueDetails,
            './faqSchema': faqSchema,
            './siteContentModel.mjs': { getSiteContentBackend: () => 'firestore' },
            './bookingPricing.mjs': pricing,
            'next/server': { connection: async () => {} },
            './siteIndexing.mjs': { getSiteIndexingMetadata: () => getSiteIndexingMetadata(environment) },
        });
        for (const path of ['/', '/reservar', '/recoleta/operacion-medellin']) {
            const metadata = seo.getPageMetadata(path, 'es');
            if (value === 'true') assert.equal(metadata.robots.index, false);
            else assert.equal(metadata.robots, undefined);
        }
        assert.equal(seo.getNoIndexMetadata('/admin', 'es').robots.index, false);
    }
});

test('trial robots allows crawling to discover noindex and omits the sitemap advertisement', async () => {
    for (const value of ['true', 'false']) {
        const environment = { SITE_NOINDEX: value };
        const robots = await load('../app/robots.js', environment, {
            './lib/seo': { getSiteUrl: () => 'https://www.gamehouseba.com' },
            './lib/siteIndexing.mjs': { isSiteNoIndex: () => isSiteNoIndex(environment) },
        });
        const result = robots.default();
        assert.equal(result.rules[0].allow, '/');
        assert.equal(result.rules[0].disallow.includes('/'), false);
        assert.equal(result.sitemap, value === 'true' ? undefined : 'https://www.gamehouseba.com/sitemap.xml');
    }
});

test('deployment profiles use the same code with explicit price, database and indexing settings', async () => {
    const trial = parseEnv(await readFile(new URL('../config/vercel-booking-test.env.example', import.meta.url), 'utf8'));
    const hosting = parseEnv(await readFile(new URL('../config/hosting-production.env.example', import.meta.url), 'utf8'));
    assert.ok(['1', '3'].includes(trial.BOOKING_DEPOSIT_AMOUNT_ARS), 'Trial must keep an explicitly low live amount.');
    assert.equal(trial.BOOKING_DEPOSITS_ENABLED, 'true');
    assert.equal(trial.DOCUMENT_STORE_BACKEND, 'firestore');
    assert.equal(trial.SITE_NOINDEX, 'true');
    assert.equal(hosting.BOOKING_DEPOSIT_AMOUNT_ARS, '20000');
    assert.equal(hosting.BOOKING_DEPOSITS_ENABLED, 'true');
    assert.equal(hosting.DOCUMENT_STORE_BACKEND, 'mysql');
    assert.equal(hosting.SITE_CONTENT_MYSQL_ENABLED, 'true');
    assert.equal(hosting.SITE_NOINDEX, 'false');
    assert.equal(trial.BOOKING_DEPOSIT_CHECKOUT_MODE, hosting.BOOKING_DEPOSIT_CHECKOUT_MODE);
});
