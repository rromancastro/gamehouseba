export function notificationEnabled() {
  return process.env.EXPENSE_NOTIFICATIONS_ENABLED === 'true' && process.env.LOCAL_SQL_MODE !== 'true';
}
