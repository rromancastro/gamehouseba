import { expenseIdentity, expenseFailure } from '@/app/lib/expenses/auth';
import { validateExpense, ExpenseError } from '@/app/lib/expenses/model.mjs';
import { limitedFormData, saveAttachment, removeAttachment } from '@/app/lib/expenses/files.mjs';
import { createExpense, listExpenses, publicExpense } from '@/app/lib/expenses/repository.mjs';
import { notificationEnabled } from '@/app/lib/expenses/notifications.mjs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const respond = data => Response.json(data, { headers: { 'Cache-Control': 'private, no-store' } });
export async function GET(req) {
  try {
    const identity = await expenseIdentity(req), filters = Object.fromEntries(new URL(req.url).searchParams);
    for (const key of ['from', 'to']) if (filters[key] && !/^\d{4}-\d{2}-\d{2}$/.test(filters[key])) throw new ExpenseError('Fecha inválida.');
    return respond({ ...await listExpenses(filters), identity, notificationsEnabled: notificationEnabled() });
  } catch (error) { return expenseFailure(error); }
}
export async function POST(req) {
  let attachment, persisted = false;
  try {
    const identity = await expenseIdentity(req);
    if (identity.role !== 'employee') throw new ExpenseError('Solo los empleados pueden cargar solicitudes.', 403);
    const form = await limitedFormData(req);
    let input;
    try { input = JSON.parse(form.get('data')); } catch { throw new ExpenseError('Datos de solicitud inválidos.'); }
    const data = validateExpense(input, identity);
    const file = form.get('attachment');
    if (file && typeof file.arrayBuffer !== 'function') throw new ExpenseError('Adjunto inválido.');
    attachment = await saveAttachment(file);
    const result = await createExpense(data, input.requestKey, attachment);
    persisted = result.created;
    if (!result.created && attachment) { await removeAttachment(attachment); attachment = null; }
    // Delivery is handled by a durable PM2 worker, independently of the HTTP request.
    return respond({ expense: publicExpense(result.expense), notificationsEnabled: notificationEnabled() });
  } catch (error) {
    // If COMMIT lost its acknowledgement, the row may reference this file.
    if (attachment && !persisted && !error.mayHaveCommitted) await removeAttachment(attachment).catch(() => {});
    return expenseFailure(error);
  }
}
