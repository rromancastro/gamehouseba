CREATE TABLE IF NOT EXISTS dashboard_file_imports (
  source_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  file_name VARCHAR(255) NOT NULL,
  import_run_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  records_count INT UNSIGNED NOT NULL,
  inserted_count INT UNSIGNED NOT NULL,
  skipped_count INT UNSIGNED NOT NULL,
  imported_at_utc DATETIME(3) NOT NULL,
  metadata JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
