import { moneyDecimal, moneyNumber, SiteContentError } from './siteContentModel.mjs';

const json = value => typeof value === 'string' ? JSON.parse(value) : value;
export async function getSqlSiteRevision(db) {
  const [[state]] = await db.execute('SELECT revision, imported_at_utc FROM site_content_state WHERE id=1');
  if (!state?.imported_at_utc) throw new SiteContentError('SITE_CONTENT_NOT_IMPORTED');
  return String(state.revision);
}
export async function listSqlPrices(db) {
  const [rows] = await db.execute('SELECT CONVERT(id USING utf8mb4) id, quantity_text, price_amount FROM site_prices ORDER BY id');
  if (!rows.length) throw new SiteContentError('EMPTY_SQL_PRICES');
  return rows.map(row => ({ id: row.id, cantidad: row.quantity_text, precio: moneyNumber(row.price_amount) }));
}
export async function readSqlCashDiscount(db) {
  const [[row]] = await db.execute('SELECT code, per_person_amount FROM site_discount_codes WHERE code=? AND CAST(code AS BINARY)=CAST(? AS BINARY) ORDER BY id LIMIT 1', ['SOLO_EFECTIVO', 'SOLO_EFECTIVO']);
  if (!row || row.per_person_amount === null || Number(row.per_person_amount) <= 0) return null;
  return { code: row.code, perPerson: moneyNumber(row.per_person_amount) };
}
export async function readSqlPopup(db) {
  const [[row]] = await db.execute('SELECT config FROM site_settings WHERE id=?', ['editable-popup']);
  return row ? json(row.config) : null;
}
export async function readSqlVenueHours(db) {
  const [[row]] = await db.execute('SELECT config FROM site_settings WHERE id=?', ['venue-hours']);
  return row ? json(row.config) : null;
}
export async function writeSqlVenueHours(pool, config) {
  await writeWithRevision(pool, connection => connection.execute(
    'INSERT INTO site_settings (id,config,source_fields,updated_at_utc) VALUES (?,?,?,UTC_TIMESTAMP(6)) ON DUPLICATE KEY UPDATE config=?,updated_at_utc=UTC_TIMESTAMP(6)',
    ['venue-hours', JSON.stringify(config), '{}', JSON.stringify(config)],
  ));
}
async function writeWithRevision(pool, write) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    // All writers and the import lock state first. The committed revision is
    // observed by every PM2 worker before using a cached SQL result.
    const [[state]] = await connection.execute('SELECT imported_at_utc FROM site_content_state WHERE id=1 FOR UPDATE');
    if (!state?.imported_at_utc) throw new SiteContentError('SITE_CONTENT_NOT_IMPORTED');
    await write(connection);
    await connection.execute('UPDATE site_content_state SET revision=revision+1 WHERE id=1');
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}
export async function updateSqlPrice(pool, id, precio) {
  const amount = moneyDecimal(precio);
  await writeWithRevision(pool, async connection => {
    const [[existing]] = await connection.execute('SELECT id FROM site_prices WHERE id=? FOR UPDATE', [id]);
    if (!existing) throw new SiteContentError('PRICE_NOT_FOUND');
    await connection.execute('UPDATE site_prices SET price_amount=?,updated_at_utc=UTC_TIMESTAMP(6) WHERE id=?', [amount, id]);
  });
}
export async function writeSqlPopup(pool, config) {
  await writeWithRevision(pool, connection => connection.execute(
    'INSERT INTO site_settings (id,config,source_fields,updated_at_utc) VALUES (?,?,?,UTC_TIMESTAMP(6)) ON DUPLICATE KEY UPDATE config=?,updated_at_utc=UTC_TIMESTAMP(6)',
    ['editable-popup', JSON.stringify(config), '{}', JSON.stringify(config)],
  ));
}
