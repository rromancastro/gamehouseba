import { expenseIdentity, expenseFailure, expenseJson } from '@/app/lib/expenses/auth';
import { ExpenseError } from '@/app/lib/expenses/model.mjs';
import { findExpense, publicExpense, changeExpense } from '@/app/lib/expenses/repository.mjs';
import { retryExpenseNotification } from '@/app/lib/expenses/notifications.mjs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const respond = data => Response.json(data, { headers: { 'Cache-Control': 'private, no-store' } });
export async function GET(req, context) {
  try { const identity = await expenseIdentity(req); return respond({ expense: publicExpense(await findExpense((await context.params).id, { identity })) }); }
  catch (error) { return expenseFailure(error); }
}
export async function PATCH(req, context) {
  try {
    const identity = await expenseIdentity(req), { id } = await context.params;
    const input = await expenseJson(req);
    if (!input || typeof input !== 'object') throw new ExpenseError('Solicitud inválida.');
    if (input.action === 'retry-notification') {
      if (identity.role !== 'partner') throw new ExpenseError('Solo los socios pueden reenviar avisos.', 403);
      await retryExpenseNotification(id);
      return respond({ expense: publicExpense(await findExpense(id)) });
    }
    return respond({ expense: await changeExpense(id, input.action, identity, { paidBy: input.paidBy, paidDate: input.paidDate, channel: 'web' }) });
  } catch (error) { return expenseFailure(error); }
}
export async function DELETE(req, context) {
  try {
    const identity = await expenseIdentity(req);
    if (identity.role !== 'partner') throw new ExpenseError('Solo los socios pueden eliminar solicitudes.', 403);
    return respond({ expense: await changeExpense((await context.params).id, 'delete', identity) });
  } catch (error) { return expenseFailure(error); }
}
