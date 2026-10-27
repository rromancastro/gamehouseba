CREATE TABLE IF NOT EXISTS dashboard_settings (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  monthly_room_target INT UNSIGNED NOT NULL,
  updated_at_utc DATETIME(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT IGNORE INTO dashboard_settings (id,monthly_room_target,updated_at_utc) VALUES (1,143,UTC_TIMESTAMP(3));
