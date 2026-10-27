CREATE TABLE IF NOT EXISTS dashboard_booking_versions (
 booking_number VARCHAR(120) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
 revision_ms BIGINT UNSIGNED NOT NULL,
 captured_ms BIGINT UNSIGNED NOT NULL,
 updated_at_utc DATETIME(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS dashboard_sync_state (
 state_key VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
 state_value JSON NOT NULL,
 updated_at_utc DATETIME(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
