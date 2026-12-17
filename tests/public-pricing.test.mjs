import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';
import { SiteContentError } from '../app/lib/siteContentModel.mjs';

const plain = value => JSON.parse(JSON.stringify(value));
async function moduleAt(path, mocks = {}, globals = {}) {
    const context = createContext({ Response, process: { env: { LOCAL_SQL_MODE: 'true' } }, console: { error() {}, warn() {} }, ...globals });
    const targetModule = new SourceTextModule(await readFile(new URL(path, import.meta.url), 'utf8'), { context });
    await targetModule.link(async name => {
        const values = name === 'react' ? {cache: fn => fn} : mocks[name];
        assert.ok(values, 'Unexpected import: ' + name);
        const dependency = new SyntheticModule(Object.keys(values), function () {
            for (const [key, value] of Object.entries(values)) this.setExport(key, value);
        }, { context });
        await dependency.link(() => {});
        await dependency.evaluate();
        return dependency;
    });
    await targetModule.evaluate();
    return targetModule.namespace;
}

async function pricesModule(discount) {
    const calls = [], cache = [];
    const query = {
        where(...args) { calls.push(['where', ...args]); return this; },
        limit(...args) { calls.push(['limit', ...args]); return this; },
        async get() { calls.push(['discount-read']); return { docs: discount == null ? [] : [{data: () => discount}] }; },
    };
    const source = await moduleAt('../app/lib/siteContentServer.js', {
        'server-only': {},
        'firebase-admin/firestore': { FieldValue: { serverTimestamp() {} } },
        './dashboard/database.mjs': { getDashboardDatabasePool: () => { throw Error('SQL must be unused'); } },
        './siteContentModel.mjs': { getSiteContentBackend: () => 'firestore', SiteContentError },
        './siteContentRepository.mjs': Object.fromEntries(['getSqlSiteRevision','listSqlPrices','readSqlCashDiscount','readSqlPopup','updateSqlPrice','writeSqlPopup'].map(key => [key, () => { throw Error('SQL must be unused'); }])),
        '@/app/lib/firebaseAdmin': { getAdminDb: () => ({ collection: name => {
            calls.push(['collection', name]);
            if (name === 'codigos_descuentos') return query;
            assert.equal(name, 'precios');
            return {get: async () => ({docs:[{id:'four',data:() => ({cantidad:4,precio:35000,privateField:'excluded'})}]})};
        }}) },
    });
    const targetModule = await moduleAt('../app/lib/publicPrices.js', {
        'server-only': {},
        'next/cache': { unstable_cache: (fn, key, options) => { cache.push({key:plain(key),options:plain(options)}); return fn; } },
        './siteContentServer': source,
        './bookeoCashDiscount': { readBookeoCashDiscount: () => { throw Error('Local profile must not query Bookeo'); } },
    });
    return { pricing: targetModule, calls, cache };
}

test('public cash discount reads only SOLO_EFECTIVO and uses the existing public pricing cache policy', async () => {
    const {pricing,calls,cache} = await pricesModule({codigo:'SOLO_EFECTIVO',descuento_por_jugador:4000,privateField:'excluded'});
    assert.deepEqual(plain(await pricing.getCachedPublicCashDiscount()), {code:'SOLO_EFECTIVO',perPerson:4000});
    assert.deepEqual(calls, [['collection','codigos_descuentos'],['where','codigo','==','SOLO_EFECTIVO'],['limit',1],['discount-read']]);
    assert.deepEqual(plain(await pricing.getCachedPublicPrices()), [{id:'four',cantidad:4,precio:35000}]);
    assert.deepEqual(cache.map(item => item.options), [
        {revalidate:43200,tags:['public-prices']},
        {revalidate:43200,tags:['public-prices']},
        {revalidate:900,tags:['public-prices']},
    ]);
    assert.notDeepEqual(cache[0].key,cache[1].key);
});

test('missing or invalid cash configuration never exposes a guessed discount', async () => {
    for (const discount of [null, {}, {codigo:'OTHER',descuento_por_jugador:4000}, ...[0,-1,NaN,Infinity,'4000',null].map(amount => ({codigo:'SOLO_EFECTIVO',descuento_por_jugador:amount}))]) {
        const {pricing} = await pricesModule(discount);
        assert.equal(await pricing.getCachedPublicCashDiscount(), null);
    }
});

test('production cash discounts come from Bookeo with a 15 minute cache, without reading stored discounts', async () => {
    const cache = [];
    let calls = 0;
    const pricing = await moduleAt('../app/lib/publicPrices.js', {
        'server-only': {},
        'next/cache': { unstable_cache: (fn, key, options) => {
            cache.push({ key, options });
            return fn;
        } },
        './siteContentServer': {
            getSiteContentContext: () => { throw Error('Discount must not depend on storage'); },
            readSitePrices: () => [],
            readSiteCashDiscount: () => { throw Error('Stored discount must be unused'); },
        },
        './bookeoCashDiscount': { readBookeoCashDiscount: async () => { calls++; return { code: 'SOLO_EFECTIVO', perPerson: 5000 }; } },
    }, { process: { env: {} } });
    assert.deepEqual(plain(await pricing.getCachedPublicCashDiscount()), { code: 'SOLO_EFECTIVO', perPerson: 5000 });
    assert.equal(calls, 1);
    assert.equal(cache.at(-1).options.revalidate, 900);
});

test('concurrent Bookeo refreshes share one probe and failures return no guessed discount', async () => {
    let resolveProbe, calls = 0;
    const reader = await moduleAt('../app/lib/bookeoCashDiscount.js', {
        'server-only': {},
        './bookeoClient': { requestBookeo() {} },
        './bookeoCashDiscount.mjs': { discoverBookeoCashDiscount: () => {
            calls++;
            return new Promise(resolve => { resolveProbe = resolve; });
        } },
    });
    const first = reader.readBookeoCashDiscount();
    const second = reader.readBookeoCashDiscount();
    assert.equal(calls, 1);
    resolveProbe({ code: 'SOLO_EFECTIVO', perPerson: 4000 });
    assert.deepEqual(plain(await Promise.all([first, second])), [
        { code: 'SOLO_EFECTIVO', perPerson: 4000 }, { code: 'SOLO_EFECTIVO', perPerson: 4000 },
    ]);
    const failed = await moduleAt('../app/lib/bookeoCashDiscount.js', {
        'server-only': {},
        './bookeoClient': { requestBookeo() {} },
        './bookeoCashDiscount.mjs': { discoverBookeoCashDiscount: async () => { throw Error('Bookeo unavailable'); } },
    });
    assert.equal(await failed.readBookeoCashDiscount(), null);
});

test('prices endpoint preserves items and stays available when only the cash discount lookup fails', async () => {
    const items = [{id:'four',cantidad:4,precio:35000}];
    for (const discountFails of [false,true]) {
        const route = await moduleAt('../app/api/prices/route.js', {
            '@/app/lib/siteContentModel.mjs': { getSiteContentBackend: () => 'firestore' },
            '@/app/lib/publicPrices': {
                getCachedPublicPrices: async () => items,
                getCachedPublicCashDiscount: async () => {
                    if (discountFails) throw Object.assign(Error('private database detail'),{code:'UNAVAILABLE'});
                    return {code:'SOLO_EFECTIVO',perPerson:4000};
                },
            },
        });
        const response = await route.GET();
        assert.equal(response.status,200);
        assert.deepEqual(await response.json(), {items,cashDiscount:discountFails ? null : {code:'SOLO_EFECTIVO',perPerson:4000}});
        assert.equal(response.headers.get('Cache-Control'),'no-store');
    }
    const failed = await moduleAt('../app/api/prices/route.js', {
        '@/app/lib/siteContentModel.mjs': { getSiteContentBackend: () => 'firestore' },
        '@/app/lib/publicPrices': {
            getCachedPublicPrices: async () => {throw Error('prices unavailable');},
            getCachedPublicCashDiscount: async () => null,
        },
    });
    assert.equal((await failed.GET()).status,500);
});

test('public pricing client adds sanitized cash details while keeping fetchPublicPrices compatible', async () => {
    const items = [{cantidad:4,precio:35000}], signal = {}, calls = [];
    const client = await moduleAt('../app/lib/publicPricesClient.js', {}, {
        fetch: async (url, options) => {
            calls.push({url,options});
            return Response.json({items,cashDiscount:{code:'SOLO_EFECTIVO',perPerson:4000,privateField:'excluded'}});
        },
    });
    assert.deepEqual(plain(await client.fetchPublicPricing(signal)), {prices:items,cashDiscount:{code:'SOLO_EFECTIVO',perPerson:4000}});
    assert.deepEqual(plain(await client.fetchPublicPrices(signal)),items);
    assert.equal(calls.length,2);
    assert.ok(calls.every(call => call.url === '/api/prices' && call.options.signal === signal));
    assert.ok(calls.every(call => call.options.cache === 'no-store'));
});

test('client handles old endpoint responses, malformed cash config and HTTP errors', async () => {
    for (const payload of [{items:[]}, {cashDiscount:{code:'OTHER',perPerson:4000}}, {cashDiscount:{code:'SOLO_EFECTIVO',perPerson:'4000'}}]) {
        const client = await moduleAt('../app/lib/publicPricesClient.js', {}, {fetch:async () => Response.json(payload)});
        assert.deepEqual(plain(await client.fetchPublicPricing()),{prices:[],cashDiscount:null});
    }
    const client = await moduleAt('../app/lib/publicPricesClient.js', {}, {fetch:async () => Response.json({error:'Unavailable'},{status:503})});
    await assert.rejects(client.fetchPublicPricing(),/Unavailable/);
    await assert.rejects(client.fetchPublicPrices(),/Unavailable/);
});
