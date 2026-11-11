import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';
import { SiteContentError } from '../app/lib/siteContentModel.mjs';

const plain = value => JSON.parse(JSON.stringify(value));
async function moduleAt(path, mocks = {}, globals = {}) {
    const context = createContext({ Response, console: { error() {}, warn() {} }, ...globals });
    const targetModule = new SourceTextModule(await readFile(new URL(path, import.meta.url), 'utf8'), { context });
    await targetModule.link(async name => {
        const values = mocks[name];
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
    });
    return { pricing: targetModule, calls, cache };
}

test('public cash discount reads only SOLO_EFECTIVO and uses the existing public pricing cache policy', async () => {
    const {pricing,calls,cache} = await pricesModule({codigo:'SOLO_EFECTIVO',descuento_por_jugador:3000,privateField:'excluded'});
    assert.deepEqual(plain(await pricing.getCachedPublicCashDiscount()), {code:'SOLO_EFECTIVO',perPerson:3000});
    assert.deepEqual(calls, [['collection','codigos_descuentos'],['where','codigo','==','SOLO_EFECTIVO'],['limit',1],['discount-read']]);
    assert.deepEqual(plain(await pricing.getCachedPublicPrices()), [{id:'four',cantidad:4,precio:35000}]);
    assert.deepEqual(cache.map(item => item.options), [
        {revalidate:43200,tags:['public-prices']},
        {revalidate:43200,tags:['public-prices']},
    ]);
    assert.notDeepEqual(cache[0].key,cache[1].key);
});

test('missing or invalid cash configuration never exposes a guessed discount', async () => {
    for (const discount of [null, {}, {codigo:'OTHER',descuento_por_jugador:3000}, ...[0,-1,NaN,Infinity,'3000',null].map(amount => ({codigo:'SOLO_EFECTIVO',descuento_por_jugador:amount}))]) {
        const {pricing} = await pricesModule(discount);
        assert.equal(await pricing.getCachedPublicCashDiscount(), null);
    }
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
                    return {code:'SOLO_EFECTIVO',perPerson:3000};
                },
            },
        });
        const response = await route.GET();
        assert.equal(response.status,200);
        assert.deepEqual(await response.json(), {items,cashDiscount:discountFails ? null : {code:'SOLO_EFECTIVO',perPerson:3000}});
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
            return Response.json({items,cashDiscount:{code:'SOLO_EFECTIVO',perPerson:3000,privateField:'excluded'}});
        },
    });
    assert.deepEqual(plain(await client.fetchPublicPricing(signal)), {prices:items,cashDiscount:{code:'SOLO_EFECTIVO',perPerson:3000}});
    assert.deepEqual(plain(await client.fetchPublicPrices(signal)),items);
    assert.equal(calls.length,2);
    assert.ok(calls.every(call => call.url === '/api/prices' && call.options.signal === signal));
    assert.ok(calls.every(call => call.options.cache === 'no-store'));
});

test('client handles old endpoint responses, malformed cash config and HTTP errors', async () => {
    for (const payload of [{items:[]}, {cashDiscount:{code:'OTHER',perPerson:3000}}, {cashDiscount:{code:'SOLO_EFECTIVO',perPerson:'3000'}}]) {
        const client = await moduleAt('../app/lib/publicPricesClient.js', {}, {fetch:async () => Response.json(payload)});
        assert.deepEqual(plain(await client.fetchPublicPricing()),{prices:[],cashDiscount:null});
    }
    const client = await moduleAt('../app/lib/publicPricesClient.js', {}, {fetch:async () => Response.json({error:'Unavailable'},{status:503})});
    await assert.rejects(client.fetchPublicPricing(),/Unavailable/);
    await assert.rejects(client.fetchPublicPrices(),/Unavailable/);
});
