CREATE TABLE IF NOT EXISTS app_data_state (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  schema_version INT NOT NULL,
  project_id VARCHAR(100) CHARACTER SET ascii NULL,
  database_id VARCHAR(100) CHARACTER SET ascii NULL,
  imported_at_utc DATETIME(6) NULL,
  authority_ready TINYINT UNSIGNED NOT NULL DEFAULT 0,
  snapshot_read_time VARCHAR(40) CHARACTER SET ascii NULL,
  revision BIGINT UNSIGNED NOT NULL,
  clock_seconds BIGINT NOT NULL,
  clock_nanos INT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO app_data_state (id,schema_version,revision,clock_seconds,clock_nanos) VALUES (1,1,0,0,0);

CREATE TABLE IF NOT EXISTS app_data_documents (
  document_key BINARY(32) NOT NULL PRIMARY KEY,
  document_path VARBINARY(6144) NOT NULL,
  collection_key BINARY(32) NOT NULL,
  document_id VARBINARY(1500) NOT NULL,
  fields_json LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  create_seconds BIGINT NOT NULL,
  create_nanos INT UNSIGNED NOT NULL,
  update_seconds BIGINT NOT NULL,
  update_nanos INT UNSIGNED NOT NULL,
  revision BIGINT UNSIGNED NOT NULL,
  INDEX app_data_collection (collection_key,document_id),
  CHECK (JSON_VALID(fields_json))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS app_data_fields (
  document_key BINARY(32) NOT NULL,
  collection_key BINARY(32) NOT NULL,
  field_name VARBINARY(128) NOT NULL,
  sort_key MEDIUMBLOB NOT NULL,
  PRIMARY KEY (document_key,field_name),
  INDEX app_data_field_lookup (collection_key,field_name,sort_key(100),document_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS app_data_collections (
  collection_key BINARY(32) NOT NULL PRIMARY KEY,
  revision BIGINT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS app_data_changes (
  operation_id VARBINARY(1500) NOT NULL PRIMARY KEY,
  source_kind VARCHAR(20) CHARACTER SET ascii NOT NULL,
  source_seconds BIGINT NOT NULL,
  source_nanos INT UNSIGNED NOT NULL,
  payload_hash BINARY(32) NOT NULL,
  payload_gzip LONGBLOB NOT NULL,
  revision BIGINT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
