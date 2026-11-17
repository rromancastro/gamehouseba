import { EMPLOYEES, PARTNERS, PEOPLE } from '../adminPermissions.mjs';
export const EXPENSE_STATUSES = { pending: 'Pendiente de aprobación', approved: 'Aprobado / Pendiente de pago', rejected: 'Rechazado', paid: 'Pagado' };
export const PAYMENT_METHODS = { cash: 'Efectivo', transfer: 'Transferencia', other: 'Otro medio' };
export const APPROVAL_COMMENT_MAX_LENGTH = 1000;
export class ExpenseError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
export function text(value, label, max, optional = false) {
  if (typeof value !== 'string' || (!optional && !value.trim()) || value.trim().length > max) throw new ExpenseError(`${label}: completá un valor válido (máximo ${max} caracteres).`);
  return value.trim();
}
export const businessDate = (date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
export function amountCents(value) {
  const amount = String(value ?? '').trim().replace(',', '.');
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(amount)) throw new ExpenseError('Indicá un importe válido con hasta dos decimales.');
  const [whole, fraction = ''] = amount.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (cents <= 0) throw new ExpenseError('El importe debe ser mayor a cero.');
  return cents;
}
export function validateExpense(input, identity, now = new Date()) {
  const allowed = identity?.role === 'employee' ? EMPLOYEES : identity?.role === 'partner' ? PARTNERS : [];
  if (!allowed.some(person => person.id === identity.id)) throw new ExpenseError('No tenés permisos para cargar solicitudes.', 403);
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ExpenseError('Datos inválidos.');
  if (!PARTNERS.some(person => person.id === input.approverId)) throw new ExpenseError('Seleccioná quién debe autorizar.');
  if (!PEOPLE.some(person => person.id === input.payerId)) throw new ExpenseError('Seleccioná quién realizará el pago.');
  if (!Object.hasOwn(PAYMENT_METHODS, input.paymentMethod)) throw new ExpenseError('Seleccioná la forma de pago.');
  const result = {
    date: businessDate(now), requesterId: identity.id, requesterName: identity.name, requesterEmail: identity.email,
    provider: text(input.provider, 'Proveedor', 160), concept: text(input.concept, 'Concepto', 1000),
    amountCents: amountCents(input.amount), approverId: input.approverId, payerId: input.payerId,
    paymentMethod: input.paymentMethod, otherPayment: '', bank: null,
  };
  if (input.paymentMethod === 'other') result.otherPayment = text(input.otherPayment, 'Otro medio', 120);
  if (input.paymentMethod === 'transfer') {
    const bank = input.bank || {};
    result.bank = {
      holder: text(bank.holder, 'Titular', 160), taxId: text(bank.taxId, 'CUIT/CUIL', 20).replace(/[\s-]/g, ''),
      account: text(bank.account || '', 'CBU/CVU', 22, true), alias: text(bank.alias || '', 'Alias', 20, true),
    };
    if (!/^\d{11}$/.test(result.bank.taxId)) throw new ExpenseError('CUIT/CUIL: indicá 11 dígitos.');
    if (result.bank.account && !/^\d{22}$/.test(result.bank.account)) throw new ExpenseError('CBU/CVU: indicá 22 dígitos.');
    if (result.bank.alias && !/^[a-zA-Z0-9.-]{6,20}$/.test(result.bank.alias)) throw new ExpenseError('El alias debe tener entre 6 y 20 letras, números, puntos o guiones.');
    if (!result.bank.account && !result.bank.alias) throw new ExpenseError('Completá CBU/CVU o alias.');
  }
  return result;
}
export const canViewExpense = (expense, identity) => identity?.role === 'partner' || (identity?.role === 'employee' && expense?.requesterId === identity.id);
export const canRecordExpensePayment = (expense, identity) => expense?.status === 'approved' && (identity?.role === 'partner' || (identity?.role === 'employee' && expense.requesterId === identity.id && expense.paymentMethod === 'cash'));
export function transitionExpense(expense, action, actor, input = {}, now = new Date()) {
  const at = now.toISOString();
  const employeeCashPayment = actor?.role === 'employee' && action === 'pay' && expense.requesterId === actor.id && expense.paymentMethod === 'cash';
  if (actor?.role !== 'partner' && !employeeCashPayment) throw new ExpenseError('No tenés permisos para realizar esta operación.', 403);
  if (expense.status === 'deleted') throw new ExpenseError('La solicitud fue eliminada.', 404);
  if (action === 'delete') {
    return { ...expense, status: 'deleted', deletion: { previousStatus: expense.status, actorId: actor.id, name: actor.name, email: actor.email || null, at } };
  }
  if (action === 'approve' || action === 'reject') {
    if (actor.id !== expense.approverId) throw new ExpenseError('Solo el socio seleccionado puede autorizar esta solicitud.', 403);
    if (expense.status !== 'pending') throw new ExpenseError('Esta solicitud ya fue resuelta.', 409);
    const comment = action === 'approve' ? text(input.comment === undefined ? '' : input.comment, 'Comentario de aprobación', APPROVAL_COMMENT_MAX_LENGTH, true) : '';
    return { ...expense, status: action === 'approve' ? 'approved' : 'rejected', decision: { actorId: actor.auditId || actor.id, name: actor.name, email: actor.email || null, at, channel: input.channel || 'web', messageId: input.messageId || null, ...(comment ? { comment } : {}), ...(input.testRecipient ? { testMode: true, testRecipient: input.testRecipient, selectedApproverId: expense.approverId } : {}) } };
  }
  if (action === 'pay') {
    if (expense.status !== 'approved') throw new ExpenseError('Solo se puede registrar el pago de un gasto aprobado y pendiente de pago.', 409);
    if (employeeCashPayment && input.paidBy && input.paidBy !== actor.id) throw new ExpenseError('Solo podés registrar tu propio pago en efectivo.', 403);
    if (employeeCashPayment && (!input.receipt?.key || !['image/jpeg', 'image/png', 'image/webp'].includes(input.receipt.mime))) throw new ExpenseError('Adjuntá una foto del ticket o comprobante para confirmar el pago en efectivo.');
    const paidBy = employeeCashPayment ? actor.id : input.paidBy;
    if (!PEOPLE.some(person => person.id === paidBy)) throw new ExpenseError('Seleccioná quién realizó el pago.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.paidDate || '') || Number.isNaN(Date.parse(input.paidDate + 'T12:00:00Z')) || new Date(input.paidDate + 'T12:00:00Z').toISOString().slice(0, 10) !== input.paidDate || input.paidDate < businessDate(new Date(expense.decision.at)) || input.paidDate > businessDate(now)) throw new ExpenseError('La fecha de pago debe estar entre la aprobación y hoy.');
    return { ...expense, status: 'paid', payment: { date: input.paidDate, paidBy, recordedBy: actor.id, recordedByName: actor.name, recordedByEmail: actor.email, at, ...(input.receipt ? { receipt: input.receipt } : {}) } };
  }
  throw new ExpenseError('Acción inválida.');
}
