import { FieldValue, Timestamp, GeoPoint } from 'firebase-admin/firestore';

const fail = code => { throw Object.assign(new Error(code), { code }); };
export const DELETE_FIELD = Symbol('delete-field');
export const plainObject = value => !!value && typeof value === 'object' && (Object.getPrototypeOf(value) === null || Object.getPrototypeOf(value)?.constructor?.name === 'Object');
export function cloneWriteData(value) {
  if (value instanceof Date) return new Date(value.getTime());
  if (Buffer.isBuffer(value)) return Buffer.from(value);
  if (value instanceof Uint8Array) return new Uint8Array(value);
  if (Array.isArray(value)) return Array.from(value, cloneWriteData);
  return plainObject(value) ? Object.fromEntries(Object.entries(value).map(([key, field]) => [key, cloneWriteData(field)])) : value;
}
export function stableJson(value) {
  if (typeof value === 'number') { if (!Number.isFinite(value)) fail('INVALID_JSON_NUMBER'); return Object.is(value, -0) ? '-0' : String(value); }
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + Array.from(value, stableJson).join(',') + ']';
  if (!value || typeof value !== 'object') fail('INVALID_JSON_VALUE');
  return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stableJson(value[key])).join(',') + '}';
}
export function timestampWire(value) {
  return new Date(value.seconds * 1000).toISOString().slice(0, 19) + '.' + String(value.nanoseconds).padStart(9, '0') + 'Z';
}
export function timestampFromWire(value) {
  const match = typeof value === 'string' && value.match(/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/);
  if (!match) fail('INVALID_TIMESTAMP');
  return new Timestamp(Date.parse(match[1] + 'Z') / 1000, Number((match[2] || '').padEnd(9, '0')));
}
export function encodeValue(value, { now, referenceName, inArray = false, parentArray = false, serverTimestamp } = {}) {
  if (value instanceof FieldValue) {
    if (inArray) fail('TRANSFORM_IN_ARRAY');
    if (value.isEqual(FieldValue.serverTimestamp()) && serverTimestamp) return serverTimestamp();
    if (value.isEqual(FieldValue.serverTimestamp()) && now) return { timestampValue: timestampWire(new Timestamp(now.seconds, Math.floor(now.nanoseconds / 1000000) * 1000000)) };
    if (value.isEqual(FieldValue.delete())) return DELETE_FIELD;
    fail('UNSUPPORTED_FIELD_TRANSFORM');
  }
  if (value === null) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'bigint') {
    if (value < -9223372036854775808n || value > 9223372036854775807n) fail('INTEGER_OUT_OF_RANGE');
    return { integerValue: String(value) };
  }
  if (typeof value === 'number') return Number.isSafeInteger(value) && !Object.is(value, -0)
    ? { integerValue: String(value) }
    : { doubleValue: Number.isNaN(value) ? 'NaN' : value === Infinity ? 'Infinity' : value === -Infinity ? '-Infinity' : value };
  if (value instanceof Date) return { timestampValue: timestampWire(Timestamp.fromDate(value)) };
  if (value instanceof Timestamp) return { timestampValue: timestampWire(new Timestamp(value.seconds, Math.floor(value.nanoseconds / 1000) * 1000)) };
  if (value instanceof GeoPoint) return { geoPointValue: { latitude: value.latitude, longitude: value.longitude } };
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) return { bytesValue: Buffer.from(value).toString('base64') };
  if (Array.isArray(value)) { if (parentArray) fail('NESTED_ARRAY'); return { arrayValue: { values: value.map(item => { const encoded = encodeValue(item, { now, referenceName, inArray: true, parentArray: true, serverTimestamp }); if (encoded === DELETE_FIELD) fail('DELETE_IN_ARRAY'); return encoded; }) } }; }
  if (value && typeof value.path === 'string' && typeof value.get === 'function') return { referenceValue: referenceName(value) };
  if (plainObject(value)) return { mapValue: { fields: encodeFields(value, { now, referenceName, inArray, serverTimestamp }) } };
  fail('UNSUPPORTED_DOCUMENT_VALUE');
}
export function encodeFields(data, context, previous = {}, merge = false) {
  if (!plainObject(data)) fail('INVALID_DOCUMENT_DATA');
  const result = new Map(merge ? Object.entries(previous) : []);
  for (const [key, value] of Object.entries(data)) {
    let encoded;
    if (merge && plainObject(value) && Object.keys(value).length) {
      encoded = { mapValue: { fields: encodeFields(value, context, result.get(key)?.mapValue?.fields || {}, true) } };
    } else encoded = encodeValue(value, context);
    if (encoded === DELETE_FIELD) { if (!merge) fail('DELETE_REQUIRES_MERGE'); result.delete(key); }
    else result.set(key, encoded);
  }
  return Object.fromEntries(result);
}
export function decodeValue(value, reference) {
  if (Object.hasOwn(value, 'nullValue')) return null;
  if (Object.hasOwn(value, 'stringValue')) return value.stringValue;
  if (Object.hasOwn(value, 'booleanValue')) return value.booleanValue;
  if (Object.hasOwn(value, 'integerValue')) { const n = BigInt(value.integerValue); return n >= BigInt(Number.MIN_SAFE_INTEGER) && n <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : n; }
  if (Object.hasOwn(value, 'doubleValue')) return Number(value.doubleValue);
  if (value.timestampValue) return timestampFromWire(value.timestampValue);
  if (value.bytesValue !== undefined) return Buffer.from(value.bytesValue, 'base64');
  if (value.referenceValue) return reference(value.referenceValue);
  if (value.geoPointValue) return new GeoPoint(value.geoPointValue.latitude ?? 0, value.geoPointValue.longitude ?? 0);
  if (value.arrayValue) return (value.arrayValue.values || []).map(item => decodeValue(item, reference));
  if (value.mapValue) return decodeFields(value.mapValue.fields || {}, reference);
  fail('INVALID_STORED_VALUE');
}
export function decodeFields(fields, reference) { return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, decodeValue(value, reference)])); }

// Exact common ordering for int64 and IEEE doubles, including values beyond
// JS safe integers. A fixed binary significand avoids decimal rounding in SQL.
function numericKey(value) {
  const n = typeof value === 'bigint' ? value : Number(value), result = Buffer.alloc(11);
  if (typeof n === 'number' && Number.isNaN(n)) return result;
  if (n === -Infinity) { result[0] = 1; return result; }
  if (n === 0 || n === 0n) { result[0] = 3; return result; }
  if (n === Infinity) { result[0] = 5; return result; }
  const negative = n < 0, absolute = negative ? -n : n;
  let exponent, significand;
  if (typeof absolute === 'bigint') {
    const bits = absolute.toString(2).length; exponent = bits - 1; significand = absolute << BigInt(64 - bits);
  } else {
    const bytes = Buffer.alloc(8); bytes.writeDoubleBE(absolute); const bits = bytes.readBigUInt64BE();
    const rawExponent = Number((bits >> 52n) & 2047n), fraction = bits & ((1n << 52n) - 1n);
    const mantissa = rawExponent ? (1n << 52n) | fraction : fraction, width = mantissa.toString(2).length;
    exponent = rawExponent ? rawExponent - 1023 : width - 1 - 1074; significand = mantissa << BigInt(64 - width);
  }
  result[0] = negative ? 2 : 4; result.writeUInt16BE(exponent + 1074, 1); result.writeBigUInt64BE(significand, 3);
  if (negative) for (let i = 1; i < result.length; i++) result[i] ^= 255;
  return result;
}
export function scalarKey(value) {
  if (Object.hasOwn(value, 'nullValue')) return Buffer.from([0]);
  if (Object.hasOwn(value, 'booleanValue')) return Buffer.from([1, value.booleanValue ? 1 : 0]);
  if (Object.hasOwn(value, 'integerValue') || Object.hasOwn(value, 'doubleValue')) return Buffer.concat([Buffer.from([2]), numericKey(value.integerValue !== undefined ? BigInt(value.integerValue) : value.doubleValue)]);
  if (value.timestampValue) { const stamp = timestampFromWire(value.timestampValue), bytes = Buffer.alloc(13); bytes[0] = 3; bytes.writeBigUInt64BE(BigInt(stamp.seconds) + (1n << 63n), 1); bytes.writeUInt32BE(stamp.nanoseconds, 9); return bytes; }
  if (Object.hasOwn(value, 'stringValue')) return Buffer.concat([Buffer.from([4]), Buffer.from(value.stringValue)]);
  if (value.bytesValue !== undefined) return Buffer.concat([Buffer.from([5]), Buffer.from(value.bytesValue, 'base64')]);
  if (value.referenceValue) return Buffer.concat([Buffer.from([6]), Buffer.from(value.referenceValue)]);
  if (value.geoPointValue) return Buffer.concat([Buffer.from([7]), numericKey(value.geoPointValue.latitude ?? 0), numericKey(value.geoPointValue.longitude ?? 0)]);
  const escape = bytes => Buffer.from([...bytes].flatMap(byte => byte === 0 ? [0, 255] : [byte]).concat([0, 0]));
  if (value.arrayValue) return Buffer.concat([Buffer.from([8]), ...(value.arrayValue.values || []).map(item => { const key = scalarKey(item); if (!key) fail('UNSUPPORTED_QUERY_VALUE'); return escape(key); }), Buffer.from([0, 0])]);
  if (value.mapValue) {
    const entries = Object.entries(value.mapValue.fields || {}).sort(([a], [b]) => Buffer.compare(Buffer.from(a), Buffer.from(b)));
    return Buffer.concat([Buffer.from([10]), ...entries.flatMap(([key, item]) => { const encoded = scalarKey(item); if (!encoded) fail('UNSUPPORTED_QUERY_VALUE'); return [escape(Buffer.from(key)), escape(encoded)]; }), Buffer.from([0, 0])]);
  }
  return null;
}
