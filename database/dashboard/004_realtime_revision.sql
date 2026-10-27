CREATE TABLE IF NOT EXISTS dashboard_report_revision (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  revision BIGINT UNSIGNED NOT NULL DEFAULT 0,
  updated_at_utc DATETIME(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT INTO dashboard_report_revision (id,revision,updated_at_utc)
VALUES (1,1,UTC_TIMESTAMP(3))
ON DUPLICATE KEY UPDATE id=dashboard_report_revision.id;
