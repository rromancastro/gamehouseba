import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { loadSiteContentSnapshot, verifySiteContent, importSiteContent } from './import-site-content.mjs';
import { getDashboardDatabaseConfig } from '../app/lib/dashboard/database.mjs';
import { getSqlSiteRevision, listSqlPrices, readSqlCashDiscount, readSqlPopup, updateSqlPrice, writeSqlPopup } from '../app/lib/siteContentRepository.mjs';
import { moneyNumber } from '../app/lib/siteContentModel.mjs';
import { validatePopupConfig, selectActivePopup } from '../app/lib/popupConfig.js';

// Integration writes are confined to this exact database, never the configured
// production database. Data changed by the test is restored before final checks.
const TEST_DATABASE = 'gamehouse_site_content_test';
export async function verifyTestDatabase(pool, snapshot, server) {
  if (server && !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(server)) throw Error('LOCAL_TEST_SERVER_REQUIRED');
  const get = route => fetch(server + route, { redirect: 'error', signal: AbortSignal.timeout(30000) });
  async function verifyHttpPrices(expected) {
    const response = await get('/api/prices');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const body = await response.json();
    assert.deepEqual(body.items, expected);
  }
  const connection = await pool.getConnection();
  let originals;
  try {
    const [[target]] = await connection.query('SELECT DATABASE() name');
    assert.equal(target.name, TEST_DATABASE);
    const counts = await verifySiteContent(connection, snapshot);
    const prices = await listSqlPrices(connection);
    if (server) {
      await verifyHttpPrices(prices);
      assert.equal((await get('/api/admin/prices')).status, 401);
    }
    assert.ok(prices.length >= 2);
    for (const price of prices) assert.equal(price.precio, moneyNumber(snapshot.prices.find(row => row.id === price.id).amount));
    const discount = await readSqlCashDiscount(connection);
    const sourceDiscount = snapshot.discounts.find(row => row.code === 'SOLO_EFECTIVO');
    if (sourceDiscount?.amount && Number(sourceDiscount.amount) > 0) assert.equal(discount.perPerson, moneyNumber(sourceDiscount.amount));
    const [savedPrices] = await connection.query('SELECT CONVERT(id USING utf8mb4) id,price_amount,updated_at_utc FROM site_prices ORDER BY id LIMIT 2');
    const [[savedPopup]] = await connection.execute('SELECT config,updated_at_utc FROM site_settings WHERE id=?', ['editable-popup']);
    assert.ok(savedPopup);
    originals = { prices: savedPrices, popup: savedPopup };
    await assert.rejects(importSiteContent(connection, snapshot), { code: 'DESTINATION_NOT_EMPTY' });
    await verifySiteContent(connection, snapshot);

    // VARCHAR collations can ignore trailing spaces. The repository must retain
    // Firestore's exact code comparison even when an earlier ID has such a code.
    await connection.beginTransaction();
    try {
      await connection.execute('INSERT INTO site_discount_codes (id,code,per_person_amount,source_fields,updated_at_utc) VALUES (?,?,?, ?,UTC_TIMESTAMP(6))', ['000-test-trailing-space', 'SOLO_EFECTIVO ', '999.00', '{}']);
      assert.deepEqual(await readSqlCashDiscount(connection), discount);
    } finally { await connection.rollback(); }

    const revision = BigInt(await getSqlSiteRevision(connection));
    await Promise.all(savedPrices.map((row, index) => updateSqlPrice(pool, row.id, moneyNumber(row.price_amount) + (index + 1) / 100)));
    assert.equal(BigInt(await getSqlSiteRevision(connection)), revision + 2n);
    const changed = await listSqlPrices(connection);
    for (const [index, row] of savedPrices.entries()) assert.equal(changed.find(price => price.id === row.id).precio, moneyNumber(row.price_amount) + (index + 1) / 100);
    if (server) {
      await verifyHttpPrices(changed);
      const response = await get('/es/recoleta/la-gran-estafa');
      assert.equal(response.status, 200);
      const html = await response.text();
      const structured = [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/g)].map(match => JSON.parse(match[1]));
      const product = structured.find(item => item['@type'] === 'Product');
      assert.ok(product?.offers);
      assert.equal(product.offers.lowPrice, Math.min(...changed.map(price => price.precio)));
      assert.equal(product.offers.highPrice, Math.max(...changed.map(price => price.precio)));
    }
    const beforeMissing = await getSqlSiteRevision(connection);
    await assert.rejects(updateSqlPrice(pool, 'missing-test-price', 1), { code: 'PRICE_NOT_FOUND' });
    assert.equal(await getSqlSiteRevision(connection), beforeMissing);

    const popup = await readSqlPopup(connection);
    const updated = { ...validatePopupConfig(popup), updatedBy: 'local-integration-test' };
    updated.variants[0].enabled = !updated.variants[0].enabled;
    await writeSqlPopup(pool, updated);
    assert.deepEqual(await readSqlPopup(connection), updated);
    if (server) {
      const response = await get('/api/popup');
      assert.equal(response.status, 200);
      assert.equal((await response.json()).enabled, Boolean(selectActivePopup(updated)));
    }
    assert.equal(BigInt(await getSqlSiteRevision(connection)), BigInt(beforeMissing) + 1n);
    return { counts, concurrentWriters: 2, exactAmounts: true, missingUpdateRolledBack: true, popupVerified: true, exactDiscountCode: true, httpVerified: Boolean(server) };
  } finally {
    try {
      if (originals) {
        await connection.beginTransaction();
        for (const row of originals.prices) await connection.execute('UPDATE site_prices SET price_amount=?,updated_at_utc=? WHERE id=?', [row.price_amount, row.updated_at_utc, row.id]);
        const config = typeof originals.popup.config === 'string' ? originals.popup.config : JSON.stringify(originals.popup.config);
        await connection.execute('UPDATE site_settings SET config=?,updated_at_utc=? WHERE id=?', [config, originals.popup.updated_at_utc, 'editable-popup']);
        await connection.execute('UPDATE site_content_state SET revision=revision+1 WHERE id=1');
        await connection.commit();
        await verifySiteContent(connection, snapshot);
        if (server) await verifyHttpPrices(await listSqlPrices(connection));
      }
    } finally { connection.release(); }
  }
}
async function main(args) {
  if (!(args.length === 1 || args.length === 3 && args[1] === '--http')) throw Error('EXPECTED_BACKUP_DIRECTORY');
  const snapshot = await loadSiteContentSnapshot(args[0]);
  const [{ default: env }, { default: mysql }] = await Promise.all([import('@next/env'), import('mysql2/promise')]);
  env.loadEnvConfig(process.cwd(), undefined, { info() {}, error() {} });
  const pool = mysql.createPool({ ...getDashboardDatabaseConfig(), database: TEST_DATABASE, connectionLimit: 3 });
  try { console.log(JSON.stringify({ database: TEST_DATABASE, verified: true, ...await verifyTestDatabase(pool, snapshot, args[2]) })); }
  finally { await pool.end(); }
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main(process.argv.slice(2)).catch(error => { console.error('Falló la prueba SQL aislada (' + (error.code || 'TEST_FAILED') + ').'); process.exitCode = 1; });
}
