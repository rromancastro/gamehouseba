import { expenseIdentity, expenseFailure, expenseJson } from '@/app/lib/expenses/auth';
import { ExpenseError, transitionExpense } from '@/app/lib/expenses/model.mjs';
import { limitedFormData, saveAttachment, removeAttachment } from '@/app/lib/expenses/files.mjs';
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
  let receipt, persisted = false;
  try {
    const identity = await expenseIdentity(req), { id } = await context.params;
    const multipart = req.headers.get('content-type')?.startsWith('multipart/form-data');
    const form = multipart ? await limitedFormData(req) : null;
    let input;
    if (form) { try { input = JSON.parse(form.get('data')); } catch { throw new ExpenseError('Datos de pago inválidos.'); } }
    else input = await expenseJson(req);
    if (!input || typeof input !== 'object') throw new ExpenseError('Solicitud inválida.');
    // Never accept a storage key or attachment metadata supplied in JSON.
    const payment = { paidBy: input.paidBy, paidDate: input.paidDate, channel: 'web', ...(input.action === 'approve' ? { comment: input.comment } : {}) };
    if (form) {
      if (input.action !== 'pay') throw new ExpenseError('El comprobante corresponde al registro del pago.');
      const expense = await findExpense(id, { identity });
      const file = form.get('receipt');
      if (!file || typeof file.arrayBuffer !== 'function' || !file.size) throw new ExpenseError('Adjuntá una foto del ticket o comprobante.');
      // Check permissions and payment date before writing a file. Rechecked under the SQL lock.
      transitionExpense(expense, 'pay', identity, { ...payment, receipt: { key: 'preflight', mime: 'image/jpeg' } });
      receipt = await saveAttachment(file);
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(receipt.mime)) throw new ExpenseError('El comprobante de pago debe ser una foto JPG, PNG o WebP.');
      payment.receipt = receipt;
    }
    if (input.action === 'retry-notification') {
      if (identity.role !== 'partner') throw new ExpenseError('Solo los socios pueden reenviar avisos.', 403);
      await retryExpenseNotification(id);
      return respond({ expense: publicExpense(await findExpense(id)) });
    }
    const expense = await changeExpense(id, input.action, identity, payment);
    persisted = true;
    return respond({ expense });
  } catch (error) {
    if (receipt && !persisted && !error.mayHaveCommitted) await removeAttachment(receipt).catch(() => {});
    return expenseFailure(error);
  }
}
export async function DELETE(req, context) {
  try {
    const identity = await expenseIdentity(req);
    if (identity.role !== 'partner') throw new ExpenseError('Solo los socios pueden eliminar solicitudes.', 403);
    return respond({ expense: await changeExpense((await context.params).id, 'delete', identity) });
  } catch (error) { return expenseFailure(error); }
}
