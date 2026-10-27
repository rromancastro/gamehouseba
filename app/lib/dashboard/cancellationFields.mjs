// Only the server reads these fields. No contact data is returned by the report.
export const CANCELLATION_FIELDS_SQL = `
JSON_UNQUOTE(JSON_EXTRACT(raw_payload,'$.customer.emailAddress')) AS contact_email,
JSON_EXTRACT(raw_payload,'$.customer.phoneNumbers') AS contact_phones,
JSON_UNQUOTE(JSON_EXTRACT(raw_payload,'$._export."Dirección de correo electrónico"')) AS export_email,
JSON_UNQUOTE(JSON_EXTRACT(raw_payload,'$._export."Teléfono"')) AS export_phone,
COALESCE(JSON_UNQUOTE(JSON_EXTRACT(raw_payload,'$.cancelationTime')),
JSON_UNQUOTE(JSON_EXTRACT(raw_payload,'$.cancellationTime'))) AS canceled_at_utc`;
