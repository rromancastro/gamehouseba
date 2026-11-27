import { Timestamp } from 'firebase-admin/firestore';
import { encodeFields, encodeValue, DELETE_FIELD, stableJson, timestampWire } from './sqlValueCodec.mjs';

export const APPLICATION_ROOTS = Object.freeze(['bookeo-api-cache', 'bookeo-api-cache-meta', 'bookeo-api-rate-limits', 'bookeo-booking-snapshots', 'booking-deposits', 'gift-cards', 'reservas-admin-status', 'whatsapp-automated-replies', 'whatsapp-booking-confirmations', 'whatsapp-booking-photos', 'whatsapp-chat-meta', 'whatsapp-chats']);
export const DATA_CONTROL_PATH = 'data-migration-control/state';
export const DATA_JOURNAL_COLLECTION = 'application-change-journal';
export const DATA_JOURNAL_FORMAT = 'gamehouse-full-data-v1';
export const SERVER_TIMESTAMP_MARKER = Object.freeze({ migrationServerTimestamp: true });
const fail = code => { throw Object.assign(Error(code), { code }); };

// Read the SDK's wire representation, rather than round an int64 through JS Number.
// This boundary is exercised against the installed SDK in the emulator checks.
export function nativeFields(snapshot) {
  if (!snapshot.exists) return undefined;
  if (!snapshot._fieldsProto) fail('UNSUPPORTED_FIRESTORE_SNAPSHOT');
  function convert(value) {
    if (value.timestampValue) {
      const stamp = value.timestampValue;
      return { timestampValue: typeof stamp === 'string' ? stamp : timestampWire(new Timestamp(Number(stamp.seconds || 0), Number(stamp.nanos || 0))) };
    }
    if (value.integerValue !== undefined) return { integerValue: String(value.integerValue) };
    if (value.bytesValue !== undefined) return { bytesValue: typeof value.bytesValue === 'string' ? value.bytesValue : Buffer.from(value.bytesValue).toString('base64') };
    if (value.doubleValue !== undefined) return { doubleValue: Number.isNaN(value.doubleValue) ? 'NaN' : value.doubleValue === Infinity ? 'Infinity' : value.doubleValue === -Infinity ? '-Infinity' : value.doubleValue };
    if (value.mapValue) return { mapValue: { fields: Object.fromEntries(Object.entries(value.mapValue.fields || {}).map(([key, item]) => [key, convert(item)])) } };
    if (value.arrayValue) return { arrayValue: { values: (value.arrayValue.values || []).map(convert) } };
    for (const key of ['nullValue', 'booleanValue', 'stringValue', 'referenceValue', 'geoPointValue']) {
      if (Object.hasOwn(value, key)) return { [key]: key === 'nullValue' ? null : JSON.parse(JSON.stringify(value[key])) };
    }
    fail('UNSUPPORTED_FIRESTORE_WIRE_VALUE');
  }
  return Object.fromEntries(Object.entries(snapshot._fieldsProto).map(([key, value]) => [key, convert(value)]));
}
export function mutationFields(before, mutation, context) {
  if (mutation.kind === 'delete') return undefined;
  if (mutation.kind !== 'update') {
    if (mutation.options && (Object.keys(mutation.options).length !== 1 || typeof mutation.options.merge !== 'boolean')) fail('UNSUPPORTED_SET_OPTIONS');
    return encodeFields(mutation.data, context, before || {}, !!mutation.options?.merge);
  }
  const fields = JSON.parse(stableJson(before || {}));
  for (const [name, value] of Object.entries(mutation.data)) {
    const segments = name.split('.'); if (segments.some(p => !p)) fail('INVALID_FIELD_PATH');
    let current = fields;
    for (const part of segments.slice(0, -1)) {
      const nested = current[part]?.mapValue?.fields || {};
      Object.defineProperty(current, part, { value: { mapValue: { fields: nested } }, enumerable: true, writable: true, configurable: true }); current = nested;
    }
    const encoded = encodeValue(value, context), key = segments.at(-1);
    if (encoded === DELETE_FIELD) delete current[key];
    else Object.defineProperty(current, key, { value: encoded, enumerable: true, writable: true, configurable: true });
  }
  return fields;
}
export function resolveServerTimestamps(value, committedAt) {
  if (!value || typeof value !== 'object') return value;
  if (value.migrationServerTimestamp === true && Object.keys(value).length === 1) {
    return { timestampValue: timestampWire(new Timestamp(committedAt.seconds, Math.floor(committedAt.nanoseconds / 1000000) * 1000000)) };
  }
  return Array.isArray(value) ? value.map(item => resolveServerTimestamps(item, committedAt)) : Object.fromEntries(Object.entries(value).map(([key, item]) => [key, resolveServerTimestamps(item, committedAt)]));
}
