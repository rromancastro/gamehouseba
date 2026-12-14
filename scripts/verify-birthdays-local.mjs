import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import mysql from 'mysql2/promise';
import {readSqlBirthdays, saveSqlBirthdays, listSqlBirthdayHistory, BIRTHDAY_SETTINGS_ID} from '../app/lib/birthdayRepository.mjs';

const server = process.argv[2] || 'http://127.0.0.1:3000';
assert.match(server, /^http:\/\/127\.0\.0\.1:\d{1,5}$/);
const local = JSON.parse(await readFile('.env.sql-local.json', 'utf8'));
assert.equal(local.host, '127.0.0.1'); assert.equal(local.database, 'gamehouse_local_sql'); assert.equal(local.port, 3306);
const pool = mysql.createPool({...local, connectionLimit: 2, multipleStatements: false});
const actor = {uid: `birthday-test-${randomUUID()}`, email: 'local-birthday-test@example.invalid'};
let original, wrote = false, expectedVersion;
try {
  const [[target]] = await pool.query('SELECT DATABASE() name'); assert.equal(target.name, 'gamehouse_local_sql');
  const [[row]] = await pool.execute('SELECT config,source_fields,updated_at_utc FROM site_settings WHERE id=?', [BIRTHDAY_SETTINGS_ID]);
  original = row || null;
  const state = await readSqlBirthdays(pool);
  const config = structuredClone(state.config);
  config.prices.play = 18001; config.prices.smart = 28001; config.prices.full = 38001; config.featured = 'smart';
  config.googleSummary = {rating: 4.9, count: 4000};
  const updated = await saveSqlBirthdays(pool, config, state.version, actor);
  wrote = true; expectedVersion = updated.version;
  assert.deepEqual((await readSqlBirthdays(pool)).config, config);
  const history = await listSqlBirthdayHistory(pool);
  assert.ok(history.some(entry => entry.actor.uid === actor.uid && entry.changes.some(change => change.field === 'prices.play')));
  assert.ok(history.some(entry => entry.actor.uid === actor.uid && entry.changes.some(change => change.field === 'googleSummary.count')));
  await assert.rejects(saveSqlBirthdays(pool, state.config, state.version, actor), {code: 'BIRTHDAY_CONFLICT'});
  for (const path of ['/es/cumpleanios', '/en/birthdays']) {
    const response = await fetch(server + path, {signal: AbortSignal.timeout(120000)});
    assert.equal(response.status, 200);
    const html = await response.text();
    const data = [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(match => JSON.parse(match[1]));
    const service = data.find(item => item['@type'] === 'Service');
    assert.deepEqual(service.offers.map(offer => offer.price), [38001, 28001, 18001]);
    assert.ok(html.includes('18.001'));
    const text = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, '');
    assert.match(text, /\+4[.,]000/);
    assert.match(text, /4[.,]9/);
    console.log(path + ': saved prices reach HTML and Offer schema');
  }
  console.log('SQL config, immutable audit and concurrent edit protection: OK');
} finally {
  if (wrote) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.execute('SELECT id FROM site_content_state WHERE id=1 FOR UPDATE');
      const current = await readSqlBirthdays(connection);
      assert.equal(current.version, expectedVersion, 'Another local editor changed the config; refusing to overwrite it.');
      if (original) await connection.execute('UPDATE site_settings SET config=?,source_fields=?,updated_at_utc=? WHERE id=?', [typeof original.config === 'string' ? original.config : JSON.stringify(original.config), typeof original.source_fields === 'string' ? original.source_fields : JSON.stringify(original.source_fields), original.updated_at_utc, BIRTHDAY_SETTINGS_ID]);
      else await connection.execute('DELETE FROM site_settings WHERE id=?', [BIRTHDAY_SETTINGS_ID]);
      const entries = await listSqlBirthdayHistory(connection);
      for (const entry of entries.filter(item => item.actor.uid === actor.uid)) await connection.execute('DELETE FROM site_settings WHERE id=?', [`birthday-history-${entry.id}`]);
      await connection.execute('UPDATE site_content_state SET revision=revision+1 WHERE id=1');
      await connection.commit(); console.log('Original local settings restored.');
    } catch (error) { await connection.rollback(); throw error; }
    finally { connection.release(); }
  }
  await pool.end();
}
