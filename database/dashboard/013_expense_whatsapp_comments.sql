CREATE TABLE IF NOT EXISTS admin_expense_whatsapp_comments (
  message_id VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  expense_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  sender VARCHAR(32) NOT NULL,
  approval_token CHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_at DATETIME(3) NOT NULL,
  KEY expense_comment_request (expense_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
