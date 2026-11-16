import { randomUUID, randomBytes } from 'node:crypto';
import { getDashboardDatabasePool } from '../dashboard/database.mjs';
import { ExpenseError, transitionExpense, canViewExpense } from './model.mjs';
import { notificationEnabled } from './config.mjs';
const decode = row => row && ({ ...(typeof row.data === 'string' ? JSON.parse(row.data) : row.data), ...(row.request_number != null ? { number: String(row.request_number) } : {}), notification: row.notification_state ? { state: row.notification_state, error: row.last_error || null, attempts: row.attempts } : undefined });
export const validExpenseId = id => /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id || '');
export function publicExpense(expense) {
  if (!expense) return null;
  const { approvalToken: _token, requestKey: _requestKey, ...data } = expense;
  if (data.attachment) { const { key: _key, ...attachment } = data.attachment; data.attachment = attachment; }
  if (data.payment?.receipt) { const { key: _key, ...receipt } = data.payment.receipt; data.payment = { ...data.payment, receipt }; }
  return data;
}
export async function findExpense(id, { includeDeleted = false, identity } = {}) {
  if (!validExpenseId(id)) throw new ExpenseError('Solicitud inválida.', 404);
  const [rows] = await getDashboardDatabasePool().execute('SELECT e.data, s.request_number, n.state AS notification_state, n.last_error, n.attempts FROM admin_expense_requests e LEFT JOIN admin_expense_numbers s ON s.expense_id = e.id LEFT JOIN admin_expense_notifications n ON n.expense_id = e.id WHERE e.id = ?', [id]);
  if (!rows[0]) throw new ExpenseError('No se encontró la solicitud.', 404);
  const expense = decode(rows[0]);
  if (identity && !canViewExpense(expense, identity)) throw new ExpenseError('No se encontró la solicitud.', 404);
  if (expense.status === 'deleted' && !includeDeleted) throw new ExpenseError('La solicitud fue eliminada.', 404);
  return expense;
}
export async function createExpense(data, requestKey, attachment) {
  if (!validExpenseId(requestKey)) throw new ExpenseError('Identificador de envío inválido.');
  const connection = await getDashboardDatabasePool().getConnection();
  let commitAttempted = false;
  try {
    await connection.beginTransaction();
    const expense = { ...data, id: randomUUID(), requestKey, approvalToken: randomBytes(24).toString('hex'), status: 'pending', attachment, createdAt: new Date().toISOString(), decision: null, payment: null };
    await connection.execute('INSERT INTO admin_expense_requests (id, request_key, requester_id, request_date, provider, status, approver_id, amount_cents, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))', [expense.id, requestKey, data.requesterId, data.date, data.provider, expense.status, data.approverId, data.amountCents, JSON.stringify(expense)]);
    const [number] = await connection.execute('INSERT INTO admin_expense_numbers (expense_id) VALUES (?)', [expense.id]);
    expense.number = String(number.insertId);
    await connection.execute('UPDATE admin_expense_requests SET data = ? WHERE id = ?', [JSON.stringify(expense), expense.id]);
    await connection.execute('INSERT INTO admin_expense_notifications (expense_id, state, next_attempt_at, updated_at) VALUES (?, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))', [expense.id, notificationEnabled() ? 'queued' : 'held']);
    commitAttempted = true;
    await connection.commit(); return { expense, created: true };
  } catch (error) {
    await connection.rollback().catch(() => {});
    if (error.code === 'ER_DUP_ENTRY') {
      const [rows] = await connection.execute('SELECT e.data, s.request_number FROM admin_expense_requests e LEFT JOIN admin_expense_numbers s ON s.expense_id = e.id WHERE e.requester_id = ? AND e.request_key = ?', [data.requesterId, requestKey]);
      if (rows[0]) return { expense: decode(rows[0]), created: false };
    }
    if (commitAttempted) error.mayHaveCommitted = true;
    throw error;
  } finally { connection.release(); }
}
export async function listExpenses(filters, identity) {
  if (!['employee', 'partner'].includes(identity?.role)) throw new ExpenseError('No tenés permisos para consultar solicitudes.', 403);
  const where = ["e.status <> 'deleted'"], values = [];
  const employee = identity.role === 'employee';
  if (employee) { where.push('e.requester_id = ?'); values.push(identity.id); }
  for (const [parameter, column] of [['status', 'e.status'], ['employee', 'e.requester_id']]) {
    if (parameter === 'employee' && employee) continue;
    if (filters[parameter]) { where.push(column + ' = ?'); values.push(filters[parameter]); }
  }
  if (filters.from) { where.push('e.request_date >= ?'); values.push(filters.from); }
  if (filters.to) { where.push('e.request_date <= ?'); values.push(filters.to); }
  if (filters.provider) { where.push('LOCATE(?, LOWER(e.provider)) > 0'); values.push(filters.provider.toLowerCase().slice(0, 160)); }
  const page = Math.max(1, Math.min(Number.parseInt(filters.page) || 1, 100000)), clause = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const db = getDashboardDatabasePool();
  const [rows] = await db.execute('SELECT e.data, s.request_number, n.state AS notification_state, n.last_error, n.attempts FROM admin_expense_requests e LEFT JOIN admin_expense_numbers s ON s.expense_id = e.id LEFT JOIN admin_expense_notifications n ON n.expense_id = e.id' + clause + ' ORDER BY s.request_number DESC, e.created_at DESC, e.id DESC LIMIT 51 OFFSET ' + ((page - 1) * 50), values);
  const [[summary]] = await db.execute("SELECT COUNT(*) AS count, COALESCE(SUM(amount_cents), 0) AS cents FROM admin_expense_requests WHERE status = 'approved'" + (employee ? ' AND requester_id = ?' : ''), employee ? [identity.id] : []);
  return { items: rows.slice(0, 50).map(row => publicExpense(decode(row))), page, hasMore: rows.length > 50, pendingPayment: { count: Number(summary.count), amountCents: Number(summary.cents) } };
}
export async function changeExpense(id, action, actor, input = {}, verify) {
  if (!validExpenseId(id)) throw new ExpenseError('Solicitud inválida.', 404);
  const connection = await getDashboardDatabasePool().getConnection();
  let commitAttempted = false;
  try {
    await connection.beginTransaction();
    const [[row]] = await connection.execute('SELECT data FROM admin_expense_requests WHERE id = ? FOR UPDATE', [id]);
    if (!row) throw new ExpenseError('No se encontró la solicitud.', 404);
    const [[number]] = await connection.execute('SELECT request_number FROM admin_expense_numbers WHERE expense_id = ?', [id]);
    if (number) row.request_number = number.request_number;
    const expense = decode(row);
    if (verify) verify(expense);
    const updated = transitionExpense(expense, action, actor, input);
    await connection.execute('UPDATE admin_expense_requests SET status = ?, data = ?, updated_at = UTC_TIMESTAMP(3) WHERE id = ?', [updated.status, JSON.stringify(updated), id]);
    // Approval and payment notice are committed together; repeated decisions cannot enqueue twice.
    if (action === 'approve' && updated.paymentMethod === 'transfer') {
      await connection.execute('INSERT INTO admin_expense_payment_notifications (expense_id, state, next_attempt_at, updated_at) VALUES (?, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))', [id, notificationEnabled() ? 'queued' : 'held']);
    }
    if (action === 'pay' || action === 'delete') await connection.execute("UPDATE admin_expense_payment_notifications SET state = 'skipped', last_error = NULL, updated_at = UTC_TIMESTAMP(3) WHERE expense_id = ? AND state IN ('queued', 'held', 'failed', 'uncertain')", [id]);
    if (action === 'delete') await connection.execute("UPDATE admin_expense_notifications SET state = 'skipped', last_error = NULL, updated_at = UTC_TIMESTAMP(3) WHERE expense_id = ? AND state IN ('queued', 'held', 'failed', 'uncertain')", [id]);
    commitAttempted = true;
    await connection.commit(); return publicExpense(updated);
  } catch (error) { await connection.rollback().catch(() => {}); if (commitAttempted) error.mayHaveCommitted = true; throw error; }
  finally { connection.release(); }
}
