CREATE TABLE IF NOT EXISTS dashboard_slot_historical_imports (
 snapshot_id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
 imported_at_utc DATETIME(3) NOT NULL,
 basis VARCHAR(120) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
