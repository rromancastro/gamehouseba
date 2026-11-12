CREATE TABLE IF NOT EXISTS admin_expense_requests (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  request_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  requester_id VARCHAR(40) NOT NULL,
  request_date DATE NOT NULL,
  provider VARCHAR(160) NOT NULL,
  status VARCHAR(16) NOT NULL,
  approver_id VARCHAR(40) NOT NULL,
  amount_cents BIGINT UNSIGNED NOT NULL,
  data JSON NOT NULL,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  UNIQUE KEY expense_request_key (requester_id, request_key),
  KEY expense_status_date (status, request_date),
  KEY expense_date (request_date, id),
  KEY expense_requester (requester_id, request_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS admin_expense_notifications (
  expense_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  state VARCHAR(16) NOT NULL,
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  next_attempt_at DATETIME(3) NOT NULL,
  locked_at DATETIME(3) NULL,
  external_id VARCHAR(255) NULL,
  last_error VARCHAR(80) NULL,
  updated_at DATETIME(3) NOT NULL,
  KEY expense_notification_queue (state, next_attempt_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
