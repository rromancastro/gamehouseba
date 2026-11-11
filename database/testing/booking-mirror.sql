-- Isolated migration verification only; not a dashboard production migration.
CREATE TABLE IF NOT EXISTS booking_migration_documents (
  document_key BINARY(32) NOT NULL PRIMARY KEY,
  document_path VARBINARY(6144) NOT NULL,
  fields_json LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  snapshot_create_time VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NULL,
  snapshot_update_time VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NULL,
  last_change_seconds BIGINT NULL,
  last_change_nanos INT UNSIGNED NULL,
  CHECK (JSON_VALID(fields_json))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS booking_migration_operations (
  operation_id VARBINARY(1500) NOT NULL PRIMARY KEY,
  payload_hash BINARY(32) NOT NULL,
  payload_json LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  source_seconds BIGINT NOT NULL,
  source_nanos INT UNSIGNED NOT NULL,
  applied_at_utc DATETIME(6) NOT NULL,
  CHECK (JSON_VALID(payload_json))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS booking_migration_state (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  schema_version INT NOT NULL,
  project_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  database_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  roots_json LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  snapshot_read_time VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NULL,
  latest_seconds BIGINT NULL,
  latest_nanos INT UNSIGNED NULL,
  revision BIGINT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO booking_migration_state (id,schema_version,revision) VALUES (1,1,0);
