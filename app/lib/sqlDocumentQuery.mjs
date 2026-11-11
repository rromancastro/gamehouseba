import { createHash } from 'node:crypto';
import { encodeValue, scalarKey } from './sqlValueCodec.mjs';

export const QUERY_FIELDS = Object.freeze(['codigo-gift-card', 'fecha-compra', 'email-destinatario-enviado', 'email-comprador-enviado', 'staleUntil', 'startTime', 'messageId', 'attemptId', 'bookingNumber', 'phone', 'receivedAt', 'customerPhoneKey']);
export const pathKey = path => createHash('sha256').update(path).digest();
export function validatePath(path, document = true) {
  const segments = typeof path === 'string' ? path.split('/') : [];
  if (!segments.length || segments.length % 2 !== (document ? 0 : 1) || Buffer.byteLength(path) > 6144 || segments.some(p => !p || p === '.' || p === '..' || Buffer.byteLength(p) > 1500)) throw Error('INVALID_DATA_PATH');
  return path;
}
export function queryOrders(query) {
  const ordered = query.orders.length ? [...query.orders] : [...new Set(query.filters.filter(f => f.op !== '==').map(f => f.field))].sort().map(field => ({ field, direction: 'asc' }));
  if (!ordered.some(o => o.field === '__name__')) ordered.push({ field: '__name__', direction: ordered.at(-1)?.direction || 'asc' });
  return ordered;
}
export function compileQuery(query, context) {
  const fields = new Map(), args = [], conditions = [], orders = queryOrders(query);
  function fieldSql(field) {
    if (field === '__name__') return 'd.document_id';
    if (!QUERY_FIELDS.includes(field)) throw Error('UNINDEXED_DATA_FIELD');
    if (!fields.has(field)) fields.set(field, `f${fields.size}`);
    return fields.get(field) + '.sort_key';
  }
  for (const filter of query.filters) {
    const column = fieldSql(filter.field), key = filter.field === '__name__' ? Buffer.from(filter.value.id || filter.value) : scalarKey(encodeValue(filter.value, context));
    if (!key || !['==', '<', '<=', '>', '>='].includes(filter.op)) throw Error('UNSUPPORTED_DATA_FILTER');
    if (filter.op !== '==' && filter.field !== '__name__') { conditions.push(`SUBSTRING(${column},1,1)=?`); args.push(key.subarray(0, 1)); }
    conditions.push(`${column} ${filter.op === '==' ? '=' : filter.op} ?`); args.push(key);
  }
  const orderSql = orders.map(order => { if (!['asc', 'desc'].includes(order.direction)) throw Error('INVALID_DATA_ORDER'); return `${fieldSql(order.field)} ${order.direction.toUpperCase()}`; });
  if (query.cursor) {
    if (!query.cursor.exists || query.cursor.ref.parent.path !== query.path) throw Error('INVALID_DATA_CURSOR');
    const values = orders.map(order => order.field === '__name__' ? Buffer.from(query.cursor.id) : scalarKey(query.cursor._fields[order.field] || {}));
    if (values.some(value => !value)) throw Error('MISSING_CURSOR_FIELD');
    const clauses = [];
    for (let i = 0; i < orders.length; i++) {
      const parts = [];
      for (let j = 0; j < i; j++) { parts.push(fieldSql(orders[j].field) + '=?'); args.push(values[j]); }
      parts.push(fieldSql(orders[i].field) + (orders[i].direction === 'desc' ? '<?' : '>?')); args.push(values[i]); clauses.push('(' + parts.join(' AND ') + ')');
    }
    conditions.push('(' + clauses.join(' OR ') + ')');
  }
  const joins = [...fields].map(([field, alias]) => { return { sql: `JOIN app_data_fields ${alias} ON ${alias}.document_key=d.document_key AND ${alias}.collection_key=d.collection_key AND ${alias}.field_name=?`, field: Buffer.from(field) }; });
  let sql = 'SELECT d.* FROM app_data_documents d ' + joins.map(j => j.sql).join(' ') + ' WHERE d.collection_key=?' + (conditions.length ? ' AND ' + conditions.join(' AND ') : '') + ' ORDER BY ' + orderSql.join(',');
  const parameters = [...joins.map(j => j.field), pathKey(query.path), ...args];
  if (query.maximum !== null) { if (!Number.isSafeInteger(query.maximum) || query.maximum < 1 || query.maximum > 10000) throw Error('INVALID_DATA_LIMIT'); sql += ' LIMIT ' + String(query.maximum); }
  return { sql, args: parameters };
}
