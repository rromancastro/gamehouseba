import {randomUUID} from 'node:crypto';
import {birthdayDefaults, birthdayChanges, validateBirthdayConfig} from './birthdayModel.mjs';

// Keep content and its immutable history in the existing site-settings store,
// included in the same backups and SQL revision transaction as other settings.
export const BIRTHDAY_SETTINGS_ID = 'birthday-page';
const conflict = () => { throw Object.assign(new Error('Otra persona modificó esta página. Recargá antes de guardar.'), {code: 'BIRTHDAY_CONFLICT'}); };
const parse = value => typeof value === 'string' ? JSON.parse(value) : value;
export const birthdayState = raw => raw ? {config: validateBirthdayConfig(raw.config), version: raw.version} : {config: birthdayDefaults(), version: 0};
export async function readSqlBirthdays(db) {
  const [[row]] = await db.execute('SELECT config FROM site_settings WHERE id=?', [BIRTHDAY_SETTINGS_ID]);
  return birthdayState(row ? parse(row.config) : null);
}
export async function listSqlBirthdayHistory(db) {
  const [rows] = await db.execute("SELECT config FROM site_settings WHERE id LIKE 'birthday-history-%' ORDER BY updated_at_utc DESC, id DESC LIMIT 50");
  return rows.map(row => parse(row.config));
}
export async function saveSqlBirthdays(pool, config, version, actor) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[state]] = await connection.execute('SELECT imported_at_utc FROM site_content_state WHERE id=1 FOR UPDATE');
    if (!state?.imported_at_utc) throw Object.assign(Error('SITE_CONTENT_NOT_IMPORTED'), {code: 'SITE_CONTENT_NOT_IMPORTED'});
    const before = await readSqlBirthdays(connection);
    if (before.version !== version) conflict();
    const changes = birthdayChanges(before.config, config);
    if (!changes.length) { await connection.commit(); return before; }
    const next = {config, version: version + 1};
    const entry = {id: randomUUID(), at: new Date().toISOString(), actor, changes, version: next.version};
    for (const [id, data] of [[BIRTHDAY_SETTINGS_ID, next], [`birthday-history-${entry.id}`, entry]]) {
      await connection.execute('INSERT INTO site_settings (id,config,source_fields,updated_at_utc) VALUES (?,?,?,UTC_TIMESTAMP(6)) ON DUPLICATE KEY UPDATE config=?,updated_at_utc=UTC_TIMESTAMP(6)', [id, JSON.stringify(data), '{}', JSON.stringify(data)]);
    }
    await connection.execute('UPDATE site_content_state SET revision=revision+1 WHERE id=1');
    await connection.commit();
    return next;
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}
export async function saveFirestoreBirthdays(db, config, version, actor) {
  const ref = db.collection('site-settings').doc(BIRTHDAY_SETTINGS_ID);
  const history = db.collection('site-settings').doc(`birthday-history-${randomUUID()}`);
  return db.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);
    const before = birthdayState(snapshot.exists ? snapshot.data() : null);
    if (before.version !== version) conflict();
    const changes = birthdayChanges(before.config, config);
    if (!changes.length) return before;
    const next = {config, version: version + 1};
    transaction.set(ref, next);
    transaction.create(history, {id: history.id, at: new Date().toISOString(), actor, changes, version: next.version});
    return next;
  });
}
