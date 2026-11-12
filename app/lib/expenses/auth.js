import { getAdminAuth } from '../firebaseAdmin';
import { adminIdentity, adminPermissions } from '../adminPermissions.mjs';
import { ExpenseError } from './model.mjs';
export async function expenseIdentity(req) {
  let user;
  try {
    const header = req.headers.get('authorization') || '';
    if (!header.startsWith('Bearer ')) throw Error();
    user = await getAdminAuth().verifyIdToken(header.slice(7), true);
  } catch { throw new ExpenseError('Sesión inválida. Volvé a ingresar.', 401); }
  const identity = adminIdentity(user.email, process.env.EXPENSE_DANIELA_EMAIL);
  if (!identity || !adminPermissions(user.email, process.env.EXPENSE_DANIELA_EMAIL).includes('expenses')) throw new ExpenseError('No tenés permisos para acceder a gastos.', 403);
  return identity;
}
export function expenseFailure(error) {
  if (!(error instanceof ExpenseError)) console.error('Expense operation failed:', error.code || error.name);
  return Response.json({ error: error instanceof ExpenseError ? error.message : 'No se pudo completar la operación. Intentá nuevamente.' }, { status: error instanceof ExpenseError ? error.status : 503, headers: { 'Cache-Control': 'private, no-store' } });
}
export async function expenseJson(req) {
  const reader = req.body?.getReader();
  if (!reader) throw new ExpenseError('Solicitud vacía.');
  const chunks = []; let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.length;
      if (size > 4096) { await reader.cancel(); throw new ExpenseError('Solicitud demasiado grande.', 413); }
      chunks.push(value);
    }
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new ExpenseError('Solicitud inválida.'); }
  } finally { reader.releaseLock(); }
}
