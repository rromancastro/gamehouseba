CREATE TABLE IF NOT EXISTS site_prices (
  id VARBINARY(1500) NOT NULL PRIMARY KEY,
  quantity_text VARCHAR(512) NOT NULL,
  price_amount DECIMAL(15,2) NOT NULL,
  source_fields JSON NOT NULL,
  updated_at_utc DATETIME(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS site_discount_codes (
  id VARBINARY(1500) NOT NULL PRIMARY KEY,
  code VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  per_person_amount DECIMAL(15,2) NULL,
  source_fields JSON NOT NULL,
  updated_at_utc DATETIME(6) NOT NULL,
  INDEX site_discount_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS site_settings (
  id VARBINARY(1500) NOT NULL PRIMARY KEY,
  config JSON NOT NULL,
  source_fields JSON NOT NULL,
  updated_at_utc DATETIME(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS site_content_state (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  revision BIGINT UNSIGNED NOT NULL,
  imported_at_utc DATETIME(6) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO site_content_state (id,revision,imported_at_utc) VALUES (1,1,NULL);
