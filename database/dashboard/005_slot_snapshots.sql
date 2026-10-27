CREATE TABLE IF NOT EXISTS dashboard_slot_snapshots (
 snapshot_id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
 range_start_utc DATETIME(3) NOT NULL,
 range_end_utc DATETIME(3) NOT NULL,
 product_id VARCHAR(120) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 source_mode VARCHAR(16) NOT NULL,
 captured_ms BIGINT UNSIGNED NOT NULL,
 total_pages INT UNSIGNED NOT NULL,
 total_items INT UNSIGNED NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'partial',
 updated_at_utc DATETIME(3) NOT NULL,
 INDEX dashboard_slot_ranges_idx (status,range_start_utc,range_end_utc)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS dashboard_slot_pages (
 snapshot_id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 page_number INT UNSIGNED NOT NULL,
 payload_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 data_json JSON NOT NULL,
 PRIMARY KEY (snapshot_id,page_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
