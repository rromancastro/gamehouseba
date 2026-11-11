import { test } from 'node:test';
import assert from 'node:assert/strict';
import { importSiteContent } from '../scripts/import-site-content.mjs';
import { getSqlSiteRevision } from '../app/lib/siteContentRepository.mjs';

const row = id => ({ id, quantity: '4 Personas', amount: '35000.00', fields: {}, updatedAt: '2026-11-11 14:38:34.000000' });
function connection({ insertFailure = false } = {}) {
  const calls = [];
  let inserts = 0;
  return {
    calls,
    beginTransaction: async () => calls.push('begin'),
    commit: async () => calls.push('commit'),
    rollback: async () => calls.push('rollback'),
    execute: async sql => {
      calls.push(sql);
      if (sql.startsWith('SELECT imported_at_utc')) return [[{ imported_at_utc: null }]];
      if (sql.startsWith('INSERT')) {
        if (++inserts === 2 && insertFailure) throw Object.assign(Error('fixture'), { code: 'WRITE_FAILURE' });
        return [{ affectedRows: 1 }];
      }
      return [{ affectedRows: 1 }];
    },
    query: async sql => {
      calls.push(sql);
      if (sql.startsWith('SELECT COUNT')) return [[{ count: 0 }]];
      return [[]]; // Deliberately fail read-back verification.
    },
  };
}
test('an import failure after an insert rolls back without publishing readiness', async () => {
  const db = connection({ insertFailure: true });
  await assert.rejects(importSiteContent(db, { prices: [row('one'), row('two')], discounts: [], settings: [] }), { code: 'WRITE_FAILURE' });
  assert.equal(db.calls.at(-1), 'rollback');
  assert.ok(!db.calls.includes('commit'));
  assert.ok(!db.calls.some(sql => sql.includes('SET imported_at_utc')));
});
test('read-back mismatch rolls back before any readiness marker can be committed', async () => {
  const db = connection();
  await assert.rejects(importSiteContent(db, { prices: [row('one')], discounts: [], settings: [] }), { code: 'IMPORT_MISMATCH' });
  assert.equal(db.calls.at(-1), 'rollback');
  assert.ok(!db.calls.includes('commit'));
  assert.ok(!db.calls.some(sql => sql.includes('SET imported_at_utc')));
});
test('an unimported SQL schema is unavailable rather than an empty successful data source', async () => {
  await assert.rejects(getSqlSiteRevision({ execute: async () => [[{ revision: '1', imported_at_utc: null }]] }), { code: 'SITE_CONTENT_NOT_IMPORTED' });
});
