import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, rmdir } from 'node:fs/promises';
import path from 'node:path';
import { localSqlEnvironment } from './local-sql-env.mjs';
import { getDashboardDatabasePool } from '../app/lib/dashboard/database.mjs';
import { adminIdentity } from '../app/lib/adminPermissions.mjs';
import { validateExpense, businessDate } from '../app/lib/expenses/model.mjs';
import { createExpense, findExpense, listExpenses, changeExpense, publicExpense } from '../app/lib/expenses/repository.mjs';
import { saveAttachment, readAttachment, removeAttachment } from '../app/lib/expenses/files.mjs';
Object.assign(process.env, await localSqlEnvironment());
assert.equal(process.env.MYSQL_HOST, '127.0.0.1'); assert.equal(process.env.MYSQL_DATABASE, 'gamehouse_local_sql');
const directory = path.resolve('.cache/expense-test-' + randomUUID());
process.env.EXPENSE_UPLOAD_DIR = directory;
const db = getDashboardDatabasePool(), ids = new Set(); let attachment, receipt;
try {
  for (const name of ['010_expense_requests.sql', '011_expense_numbers.sql', '012_expense_payment_notifications.sql']) {
    const migration = await readFile(new URL('../database/dashboard/' + name, import.meta.url), 'utf8');
    for (const sql of migration.split(';').map(value => value.trim()).filter(Boolean)) await db.query(sql);
  }
  const actor = adminIdentity('flucero.gamehouse@gmail.com'), maca = adminIdentity('gamehouse@admin.com'), ivan = adminIdentity('ivan.gamehouse1022@gmail.com');
  const input = validateExpense({ provider: 'Prueba ' + randomUUID(), concept: 'Solo verificación local', amount: '123.45', approverId: 'macarena', payerId: 'flor', paymentMethod: 'cash' }, actor);
  const legacyId = randomUUID(), legacy = { ...input, id: legacyId, requestKey: randomUUID(), status: 'rejected', attachment: null, decision: null, payment: null };
  await db.execute('INSERT INTO admin_expense_requests (id, request_key, requester_id, request_date, provider, status, approver_id, amount_cents, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))', [legacyId, legacy.requestKey, actor.id, input.date, 'Legacy ' + legacyId, legacy.status, input.approverId, input.amountCents, JSON.stringify(legacy)]); ids.add(legacyId);
  const numbering = await readFile(new URL('../database/dashboard/011_expense_numbers.sql', import.meta.url), 'utf8');
  const backfill = async () => { for (const sql of numbering.split(';').map(value => value.trim()).filter(Boolean)) await db.query(sql); };
  await backfill(); const legacyNumber = (await findExpense(legacyId)).number;
  assert.match(legacyNumber, /^[1-9]\d*$/); await backfill(); assert.equal((await findExpense(legacyId)).number, legacyNumber);
  const parallel = await Promise.all([createExpense({ ...input, provider: 'Parallel A ' + randomUUID() }, randomUUID(), null), createExpense({ ...input, provider: 'Parallel B ' + randomUUID() }, randomUUID(), null)]);
  for (const item of parallel) ids.add(item.expense.id);
  assert.notEqual(parallel[0].expense.number, parallel[1].expense.number);
  attachment = await saveAttachment(new File([Buffer.from('%PDF-1.7\nlocal test')], 'presupuesto.pdf', { type: 'application/pdf' }));
  assert.equal((await readAttachment(attachment)).toString(), '%PDF-1.7\nlocal test');
  const key = randomUUID();
  const [one, two] = await Promise.all([createExpense(input, key, attachment), createExpense(input, key, attachment)]);
  ids.add(one.expense.id); ids.add(two.expense.id);
  assert.equal(one.expense.id, two.expense.id); assert.equal(Number(one.created) + Number(two.created), 1);
  assert.match(one.expense.number, /^[1-9]\d*$/); assert.equal(one.expense.number, two.expense.number);
  const id = one.expense.id;
  assert.equal(publicExpense(one.expense).approvalToken, undefined); assert.equal(publicExpense(one.expense).attachment.key, undefined);
  assert.equal((await listExpenses({ provider: input.provider }, actor)).items.length, 1);
  const emi = adminIdentity('emilianotaffarel50@gmail.com');
  assert.equal((await listExpenses({ provider: input.provider, employee: 'flor' }, emi)).items.length, 0);
  await assert.rejects(findExpense(id, { identity: emi }), error => error.status === 404);
  assert.equal((await findExpense(id, { identity: actor })).id, id);
  assert.equal((await findExpense(id, { identity: maca })).id, id);
  const ownSummary = (await listExpenses({}, actor)).pendingPayment;
  const partnerInput = validateExpense({ ...input, amount: '123.45', provider: 'Socio ' + randomUUID() }, ivan);
  const partnerRequest = await createExpense(partnerInput, randomUUID(), null); ids.add(partnerRequest.expense.id);
  assert.ok(BigInt(partnerRequest.expense.number) > BigInt(one.expense.number));
  await changeExpense(partnerRequest.expense.id, 'approve', maca);
  assert.deepEqual((await listExpenses({}, actor)).pendingPayment, ownSummary);
  assert.equal((await listExpenses({ provider: partnerInput.provider }, maca)).items.length, 1);
  assert.equal((await listExpenses({ provider: partnerInput.provider }, actor)).items.length, 0);
  const cashInput = validateExpense({ ...input, amount: '123.45', provider: 'Efectivo ' + randomUUID(), payerId: 'emi' }, emi);
  const cashRequest = await createExpense(cashInput, randomUUID(), null); ids.add(cashRequest.expense.id);
  await changeExpense(cashRequest.expense.id, 'approve', maca);
  await assert.rejects(changeExpense(cashRequest.expense.id, 'pay', emi, { paidBy: 'emi', paidDate: businessDate() }), /foto/);
  receipt = await saveAttachment(new File([Buffer.from([255, 216, 255, 0])], 'ticket.jpg', { type: 'image/jpeg' }));
  const employeePayment = await changeExpense(cashRequest.expense.id, 'pay', emi, { receipt, paidBy: 'emi', paidDate: businessDate() });
  assert.equal(employeePayment.payment.receipt.key, undefined);
  assert.equal((await findExpense(cashRequest.expense.id)).payment.receipt.key, receipt.key);
  assert.equal((await readAttachment((await findExpense(cashRequest.expense.id)).payment.receipt)).length, 4);
  assert.equal(employeePayment.payment.recordedBy, 'emi'); assert.equal(employeePayment.payment.paidBy, 'emi');
  await assert.rejects(changeExpense(id, 'pay', ivan, { paidBy: 'flor', paidDate: businessDate() }), /gasto aprobado/);
  await assert.rejects(changeExpense(id, 'approve', ivan), /socio seleccionado/);
  const decisions = await Promise.allSettled([changeExpense(id, 'approve', maca), changeExpense(id, 'reject', maca)]);
  assert.equal(decisions.filter(item => item.status === 'fulfilled').length, 1);
  assert.equal(decisions.filter(item => item.status === 'rejected')[0].reason.status, 409);
  if ((await findExpense(id)).status === 'approved') {
    const payments = await Promise.allSettled([changeExpense(id, 'pay', ivan, { paidBy: 'flor', paidDate: businessDate() }), changeExpense(id, 'pay', maca, { paidBy: 'flor', paidDate: businessDate() })]);
    assert.equal(payments.filter(item => item.status === 'fulfilled').length, 1);
    assert.equal((await findExpense(id)).payment.paidBy, 'flor');
  }
  const [[notification]] = await db.execute('SELECT COUNT(*) AS count, MAX(state) AS state FROM admin_expense_notifications WHERE expense_id = ?', [id]); assert.equal(Number(notification.count), 1); assert.equal(notification.state, 'held');
  const notices = async expenseId => (await db.execute('SELECT state FROM admin_expense_payment_notifications WHERE expense_id = ?', [expenseId]))[0];
  assert.equal((await notices(cashRequest.expense.id)).length, 0);
  for (const approver of [maca, ivan, adminIdentity('difrancesco.daniela@gmail.com')]) {
    const transfer = await createExpense(validateExpense({ ...input, amount: '123.45', provider: 'Transfer test ' + randomUUID(), paymentMethod: 'transfer', approverId: approver.id, payerId: 'ivan', bank: { holder: 'Titular', taxId: '20123456789', alias: 'cuenta.prueba' } }, actor), randomUUID(), null);
    ids.add(transfer.expense.id);
    assert.equal((await notices(transfer.expense.id)).length, 0);
    await changeExpense(transfer.expense.id, 'approve', approver);
    assert.equal((await notices(transfer.expense.id))[0].state, 'held');
    await assert.rejects(changeExpense(transfer.expense.id, 'approve', approver), error => error.status === 409);
    assert.equal((await notices(transfer.expense.id)).length, 1);
    await changeExpense(transfer.expense.id, approver.id === 'ivan' ? 'delete' : 'pay', ivan, { paidBy: 'ivan', paidDate: businessDate() });
    assert.equal((await notices(transfer.expense.id))[0].state, 'skipped');
  }
  const beforeDelete = await findExpense(id);
  const removed = await changeExpense(id, 'delete', ivan);
  assert.equal(removed.number, one.expense.number);
  assert.equal(removed.deletion.previousStatus, beforeDelete.status); assert.equal(removed.deletion.actorId, 'ivan');
  assert.equal((await listExpenses({ provider: input.provider }, actor)).items.length, 0);
  assert.equal((await listExpenses({ provider: input.provider, status: 'deleted' }, maca)).items.length, 0);
  await assert.rejects(findExpense(id), error => error.status === 404);
  assert.equal((await findExpense(id, { includeDeleted: true })).status, 'deleted');
  const [[cancelled]] = await db.execute('SELECT state FROM admin_expense_notifications WHERE expense_id = ?', [id]); assert.equal(cancelled.state, 'skipped');
  await assert.rejects(changeExpense(id, 'pay', maca, { paidBy: 'flor', paidDate: businessDate() }), error => error.status === 404);
  console.log('Gastos SQL local: numeración única, migración de existentes, adjunto privado, filtros, permisos y decisiones/pagos concurrentes OK. Sin notificaciones reales.');
} finally {
  for (const id of ids) {
    await db.execute('DELETE FROM admin_expense_payment_notifications WHERE expense_id = ?', [id]);
    await db.execute('DELETE FROM admin_expense_notifications WHERE expense_id = ?', [id]);
    await db.execute('DELETE FROM admin_expense_numbers WHERE expense_id = ?', [id]);
    await db.execute('DELETE FROM admin_expense_requests WHERE id = ?', [id]);
  }
  if (attachment) await removeAttachment(attachment);
  if (receipt) await removeAttachment(receipt);
  await rmdir(directory).catch(error => { if (error.code !== 'ENOENT') throw error; });
  await db.end();
}
