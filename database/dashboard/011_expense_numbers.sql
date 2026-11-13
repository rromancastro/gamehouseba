CREATE TABLE IF NOT EXISTS admin_expense_numbers (
  request_number BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  expense_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  UNIQUE KEY expense_number_id (expense_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO admin_expense_numbers (expense_id)
SELECT e.id
FROM admin_expense_requests e
LEFT JOIN admin_expense_numbers n ON n.expense_id = e.id
WHERE n.expense_id IS NULL
ORDER BY e.created_at, e.id;
