-- Timestamps ending in _utc store UTC. Reports use America/Argentina/Buenos_Aires.
-- Monetary values are exact DECIMALs, never floating-point columns.
CREATE TABLE IF NOT EXISTS dashboard_venues (
  id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  name VARCHAR(120) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS dashboard_products (
  product_id VARCHAR(120) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  product_name VARCHAR(255) NOT NULL,
  venue_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
  raw_payload JSON NULL,
  synced_at_utc DATETIME(3) NOT NULL,
  INDEX dashboard_products_venue_idx (venue_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS dashboard_bookings (
  booking_number VARCHAR(120) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  product_id VARCHAR(120) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  product_name VARCHAR(255) NOT NULL,
  customer_id VARCHAR(120) NULL,
  title TEXT NULL,
  creation_time_utc DATETIME(3) NOT NULL,
  start_time_utc DATETIME(3) NOT NULL,
  end_time_utc DATETIME(3) NULL,
  source_updated_at_utc DATETIME(3) NULL,
  participants_count SMALLINT UNSIGNED NOT NULL,
  canceled BOOLEAN NOT NULL,
  accepted BOOLEAN NULL,
  no_show BOOLEAN NULL,
  is_event BOOLEAN NOT NULL,
  adapted_for_children BOOLEAN NULL,
  experience VARCHAR(255) NULL,
  promotion_name VARCHAR(255) NULL,
  currency CHAR(3) CHARACTER SET ascii COLLATE ascii_bin NULL,
  total_gross DECIMAL(15,2) NULL,
  total_net DECIMAL(15,2) NULL,
  total_taxes DECIMAL(15,2) NULL,
  total_paid DECIMAL(15,2) NULL,
  raw_payload JSON NOT NULL,
  payload_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  synced_at_utc DATETIME(3) NOT NULL,
  INDEX dashboard_bookings_start_idx (start_time_utc),
  INDEX dashboard_bookings_creation_idx (creation_time_utc),
  INDEX dashboard_bookings_product_start_idx (product_id, start_time_utc),
  INDEX dashboard_bookings_customer_idx (customer_id),
  INDEX dashboard_bookings_source_updated_idx (source_updated_at_utc),
  CONSTRAINT dashboard_bookings_participants_check CHECK (participants_count >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- No product foreign key: booking ingestion must work before product metadata arrives.
CREATE TABLE IF NOT EXISTS dashboard_import_runs (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  range_start_utc DATETIME(3) NOT NULL,
  range_end_utc DATETIME(3) NOT NULL,
  filter_type VARCHAR(32) NOT NULL,
  status VARCHAR(24) NOT NULL,
  next_page INT UNSIGNED NOT NULL DEFAULT 1,
  page_navigation_token TEXT NULL,
  processed_count INT UNSIGNED NOT NULL DEFAULT 0,
  started_at_utc DATETIME(3) NOT NULL,
  updated_at_utc DATETIME(3) NOT NULL,
  finished_at_utc DATETIME(3) NULL,
  error_code VARCHAR(120) NULL,
  INDEX dashboard_import_runs_status_idx (status, updated_at_utc),
  CONSTRAINT dashboard_import_range_check CHECK (range_end_utc > range_start_utc),
  CONSTRAINT dashboard_import_status_check CHECK (status IN ('running','completed','failed','paused')),
  CONSTRAINT dashboard_import_filter_check CHECK (filter_type IN ('startTime','lastUpdatedTime'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO dashboard_venues (id, name) VALUES ('recoleta', 'Recoleta'), ('palermo', 'Palermo')
ON DUPLICATE KEY UPDATE name = dashboard_venues.name;
