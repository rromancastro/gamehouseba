import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SourceTextModule, SyntheticModule, createContext } from 'node:vm';
import { EMPLOYEES, PARTNERS, adminIdentity, adminPermissions } from '../app/lib/adminPermissions.mjs';
import * as model from '../app/lib/expenses/model.mjs';
import { attachmentType, limitedFormData } from '../app/lib/expenses/files.mjs';
import { notificationEnabled } from '../app/lib/expenses/config.mjs';
const employee = { ...EMPLOYEES[0], role: 'employee' };
const maca = { ...PARTNERS[1], role: 'partner' };
const ivan = { ...PARTNERS[0], role: 'partner' };
const fixture = overrides => ({ provider: 'Ferretería', concept: 'Materiales', amount: '45000.15', approverId: 'macarena', payerId: 'flor', paymentMethod: 'cash', ...overrides });
const pending = () => ({ ...model.validateExpense(fixture(), employee), id: '6e04aa92-e482-46cc-b2bc-d45e7e54a606', number: '17', status: 'pending', approvalToken: 'a'.repeat(48) });
async function load(file, mocks, globals = {}) {
  const context = createContext({ Response, Request, URL, Buffer, FormData, Blob, AbortSignal, console, process: { env: {} }, ...globals });
  const target = new SourceTextModule(await readFile(new URL(file, import.meta.url), 'utf8'), { context });
  await target.link(async name => {
    assert.ok(mocks[name], 'Unexpected dependency ' + name);
    const dependency = new SyntheticModule(Object.keys(mocks[name]), function () { for (const [key, value] of Object.entries(mocks[name])) this.setExport(key, value); }, { context });
    await dependency.link(() => {}); await dependency.evaluate(); return dependency;
  });
  await target.evaluate(); return target.namespace;
}
test('employees receive agreed menus, Macarena all sections, other partners only expenses', () => {
  for (const employee of EMPLOYEES) {
    const permissions = adminPermissions(employee.email);
    for (const permission of ['reservas', 'gift-cards', 'whatsapp', 'popup', 'expenses']) assert.ok(permissions.includes(permission));
    assert.equal(permissions.includes('precios'), ['emi', 'lucas'].includes(employee.id));
  }
  assert.deepEqual(adminPermissions('gamehouse@admin.com'), ['reservas', 'gift-cards', 'whatsapp', 'popup', 'precios', 'expenses']);
  assert.deepEqual(adminPermissions('ivan.gamehouse1022@gmail.com'), ['expenses']);
  assert.deepEqual(adminPermissions('difrancesco.daniela@gmail.com'), ['expenses']);
  assert.equal(adminIdentity('difrancesco.daniela@gmail.com', '').id, 'daniela');
  assert.deepEqual(adminPermissions('daniela@example.com', 'daniela@example.com'), ['expenses']);
  assert.equal(adminIdentity(' DANIELA@example.com ', 'daniela@example.com').id, 'daniela');
  assert.equal(adminIdentity('impostor@admin.evil.example'), null);
  assert.deepEqual(adminPermissions('stranger@example.com'), []);
});
test('server owns date and requester, validates money and transfer alternatives', () => {
  const request = model.validateExpense({ ...fixture(), date: '1999-01-01', requesterId: 'lucas' }, employee, new Date('2026-11-12T02:00:00Z'));
  assert.equal(request.date, '2026-11-11'); assert.equal(request.requesterId, 'flor'); assert.equal(request.amountCents, 4500015);
  for (const amount of ['0', '-1', '1e3', 'Infinity', '1.234', '999999999999']) assert.throws(() => model.validateExpense(fixture({ amount }), employee));
  const bank = { holder: 'Titular', taxId: '20-12345678-6', account: '', alias: 'titular.cuenta' };
  assert.equal(model.validateExpense(fixture({ paymentMethod: 'transfer', bank }), employee).bank.alias, bank.alias);
  assert.ok(model.validateExpense(fixture({ paymentMethod: 'transfer', bank: { ...bank, account: '1'.repeat(22), alias: '' } }), employee));
  for (const invalid of [{ ...bank, account: '', alias: '' }, { ...bank, taxId: '123' }, { ...bank, account: '123' }]) assert.throws(() => model.validateExpense(fixture({ paymentMethod: 'transfer', bank: invalid }), employee));
  assert.throws(() => model.validateExpense(fixture({ paymentMethod: 'other', otherPayment: '' }), employee));
  for (const partner of PARTNERS) assert.equal(model.validateExpense(fixture(), { ...partner, role: 'partner' }).requesterId, partner.id);
  assert.throws(() => model.validateExpense(fixture(), { id: 'unknown', role: 'employee' }), error => error.status === 403);
});
test('only chosen partner decides, no changes after resolution, only approved expenses can be paid once', () => {
  const request = pending();
  assert.throws(() => model.transitionExpense(request, 'approve', employee), error => error.status === 403);
  assert.throws(() => model.transitionExpense(request, 'approve', ivan), /socio seleccionado/);
  assert.throws(() => model.transitionExpense(request, 'pay', ivan), /gasto aprobado/);
  const approved = model.transitionExpense(request, 'approve', maca, {}, new Date('2026-11-12T15:00:00Z'));
  assert.equal(approved.decision.actorId, 'macarena');
  assert.throws(() => model.transitionExpense(approved, 'reject', maca), /ya fue resuelta/);
  assert.throws(() => model.transitionExpense(approved, 'pay', ivan, { paidBy: 'flor', paidDate: '2026-11-11' }, new Date('2026-11-12T16:00:00Z')));
  const paid = model.transitionExpense(approved, 'pay', ivan, { paidBy: 'flor', paidDate: '2026-11-12' }, new Date('2026-11-12T16:00:00Z'));
  assert.equal(paid.status, 'paid'); assert.equal(paid.payment.paidBy, 'flor'); assert.equal(paid.payment.recordedBy, 'ivan');
  assert.throws(() => model.transitionExpense(paid, 'pay', maca), /gasto aprobado/);
  const rejected = model.transitionExpense(request, 'reject', maca);
  assert.throws(() => model.transitionExpense(rejected, 'pay', ivan), /gasto aprobado/);
});
test('every partner can record payments and delete; employees cannot delete; deleted history stays immutable', () => {
  const approved = model.transitionExpense(pending(), 'approve', maca, {}, new Date('2026-11-12T15:00:00Z'));
  for (const partner of PARTNERS) {
    const actor = { ...partner, role: 'partner' };
    const paid = model.transitionExpense(approved, 'pay', actor, { paidBy: 'flor', paidDate: '2026-11-12' }, new Date('2026-11-12T16:00:00Z'));
    assert.equal(paid.payment.recordedBy, partner.id);
    for (const expense of [pending(), approved, { ...pending(), status: 'rejected' }, paid]) {
      const deleted = model.transitionExpense(expense, 'delete', actor);
      assert.equal(deleted.status, 'deleted'); assert.equal(deleted.deletion.actorId, partner.id); assert.equal(deleted.deletion.previousStatus, expense.status);
      assert.deepEqual(deleted.decision, expense.decision); assert.deepEqual(deleted.payment, expense.payment);
      for (const action of ['approve', 'reject', 'pay', 'delete']) assert.throws(() => model.transitionExpense(deleted, action, actor), error => error.status === 404);
      assert.throws(() => model.transitionExpense(expense, 'delete', employee), error => error.status === 403);
    }
  }
  assert.equal(model.transitionExpense(approved, 'pay', employee, { paidBy: 'flor', paidDate: '2026-11-12' }, new Date('2026-11-12T16:00:00Z')).payment.recordedBy, 'flor');
});
test('employee visibility and cash payments are limited to their own approved requests', () => {
  const emi = { ...EMPLOYEES[1], role: 'employee' }, request = pending();
  const approved = model.transitionExpense(request, 'approve', maca, {}, new Date('2026-11-12T15:00:00Z'));
  assert.equal(model.canViewExpense(request, employee), true); assert.equal(model.canViewExpense(request, emi), false);
  for (const partner of PARTNERS) assert.equal(model.canViewExpense(request, { ...partner, role: 'partner' }), true);
  assert.equal(model.canRecordExpensePayment(approved, employee), true); assert.equal(model.canRecordExpensePayment(approved, emi), false);
  assert.equal(model.canRecordExpensePayment(request, employee), false);
  for (const paymentMethod of ['transfer', 'other']) {
    const other = { ...approved, paymentMethod };
    assert.equal(model.canRecordExpensePayment(other, employee), false);
    assert.throws(() => model.transitionExpense(other, 'pay', employee, { paidBy: 'flor', paidDate: '2026-11-12' }), error => error.status === 403);
  }
  assert.throws(() => model.transitionExpense(approved, 'pay', emi, { paidBy: 'emi', paidDate: '2026-11-12' }), error => error.status === 403);
  assert.throws(() => model.transitionExpense(approved, 'pay', employee, { paidBy: 'ivan', paidDate: '2026-11-12' }), error => error.status === 403);
  assert.throws(() => model.transitionExpense(request, 'pay', employee, { paidDate: '2026-11-12' }), error => error.status === 409);
  const paid = model.transitionExpense(approved, 'pay', employee, { paidDate: '2026-11-12' }, new Date('2026-11-12T16:00:00Z'));
  assert.equal(paid.payment.paidBy, 'flor'); assert.equal(paid.payment.recordedBy, 'flor');
});
test('DELETE API rejects employees before storage and permits each partner', async () => {
  let identity = employee, calls = 0;
  const route = await load('../app/api/admin/expenses/[id]/route.js', {
    '@/app/lib/expenses/auth': { expenseIdentity: async () => identity, expenseFailure: error => Response.json({ error: error.message }, { status: error.status || 500 }), expenseJson: async () => ({}) },
    '@/app/lib/expenses/model.mjs': model,
    '@/app/lib/expenses/repository.mjs': { findExpense: async () => pending(), publicExpense: value => value, changeExpense: async (id, action, actor) => { calls++; assert.equal(id, pending().id); return model.transitionExpense(pending(), action, actor); } },
    '@/app/lib/expenses/notifications.mjs': { retryExpenseNotification: async () => {} },
  });
  const request = () => new Request('https://example.com/api/admin/expenses/' + pending().id, { method: 'DELETE' });
  const context = { params: Promise.resolve({ id: pending().id }) };
  assert.equal((await route.DELETE(request(), context)).status, 403); assert.equal(calls, 0);
  for (const partner of PARTNERS) {
    identity = { ...partner, role: 'partner' };
    const response = await route.DELETE(request(), context);
    assert.equal(response.status, 200); assert.equal((await response.json()).expense.deletion.actorId, partner.id);
  }
  assert.equal(calls, 3);
});
test('detail and attachment endpoints always check the authenticated requester scope', async () => {
  const emi = { ...EMPLOYEES[1], role: 'employee' }, record = { ...pending(), attachment: { name: 'presupuesto.pdf', mime: 'application/pdf' } };
  let identity = emi, reads = 0;
  const mocks = {
    '@/app/lib/expenses/auth': { expenseIdentity: async () => identity, expenseFailure: error => Response.json({ error: error.message }, { status: error.status || 500 }), expenseJson: async () => ({}) },
    '@/app/lib/expenses/model.mjs': model,
    '@/app/lib/expenses/repository.mjs': { findExpense: async (_id, options) => { assert.equal(options.identity, identity); if (!model.canViewExpense(record, identity)) throw new model.ExpenseError('No encontrada.', 404); return record; }, publicExpense: value => ({ requesterId: value.requesterId }), changeExpense: async () => {} },
    '@/app/lib/expenses/notifications.mjs': { retryExpenseNotification: async () => {} },
    '@/app/lib/expenses/files.mjs': { readAttachment: async () => { reads++; return Buffer.from('%PDF-1.7'); } },
  };
  for (const file of ['../app/api/admin/expenses/[id]/route.js', '../app/api/admin/expenses/[id]/attachment/route.js']) {
    const route = await load(file, mocks), context = { params: Promise.resolve({ id: record.id }) };
    identity = emi; reads = 0;
    assert.equal((await route.GET(new Request('https://test'), context)).status, 404); assert.equal(reads, 0);
    identity = employee;
    assert.equal((await route.GET(new Request('https://test'), context)).status, 200);
    identity = maca;
    assert.equal((await route.GET(new Request('https://test'), context)).status, 200);
  }
});
test('attachment signatures reject html masquerading as documents and body limits apply before parsing', async () => {
  assert.equal(attachmentType(Buffer.from('%PDF-1.7')).mime, 'application/pdf');
  assert.equal(attachmentType(Buffer.from([255, 216, 255, 0])).mime, 'image/jpeg');
  assert.throws(() => attachmentType(Buffer.from('<script>alert(1)</script>')));
  await assert.rejects(limitedFormData(new Request('https://test', { method: 'POST', headers: { 'content-length': String(11 * 1024 * 1024) }, body: 'x' })), /tamaño/);
});
test('WhatsApp checks sender, per-request token and chosen approver, acknowledges duplicates', async () => {
  let current = pending(), saves = 0;
  const crypto = await import('node:crypto');
  const notifications = await load('../app/lib/expenses/notifications.mjs', {
    nodemailer: { default: {} }, sharp: { default: () => {} }, 'node:crypto': { timingSafeEqual: crypto.timingSafeEqual },
    '../dashboard/database.mjs': { getDashboardDatabasePool: () => { throw Error('No SQL expected'); } },
    '../adminPermissions.mjs': { PARTNERS, PEOPLE: [...EMPLOYEES, ...PARTNERS] },
    './repository.mjs': { validExpenseId: id => id === current.id, findExpense: async () => current, changeExpense: async (id, action, actor, input, verify) => { assert.equal(id, current.id); verify(current); current = model.transitionExpense(current, action, actor, input); saves++; } },
    './files.mjs': { readAttachment: async () => {} }, './model.mjs': model,
    './config.mjs': { notificationEnabled },
  });
  const message = { id: 'wamid.reply', from: '5491136662157', button: { payload: `expense:${current.id}:approve:${current.approvalToken}` } };
  assert.equal(await notifications.handleExpenseWhatsAppMessage({ ...message, from: '5491100000000' }), true); assert.equal(saves, 0);
  await notifications.handleExpenseWhatsAppMessage({ ...message, from: '5492665036482' }); assert.equal(saves, 0);
  await notifications.handleExpenseWhatsAppMessage({ ...message, from: '5491150299822' }); assert.equal(saves, 0);
  await notifications.handleExpenseWhatsAppMessage({ ...message, button: { payload: `expense:${current.id}:approve:${'b'.repeat(48)}` } }); assert.equal(saves, 0);
  await notifications.handleExpenseWhatsAppMessage(message); assert.equal(saves, 1); assert.equal(current.status, 'approved'); assert.equal(current.decision.channel, 'whatsapp');
  assert.equal(current.decision.actorId, 'macarena'); assert.equal(current.decision.testMode, undefined); assert.equal(current.decision.email, 'gamehouse@admin.com');
  await notifications.handleExpenseWhatsAppMessage(message); assert.equal(saves, 1);
  current = { ...pending(), approverId: 'daniela' };
  await notifications.handleExpenseWhatsAppMessage(message); assert.equal(saves, 1);
  await notifications.handleExpenseWhatsAppMessage({ ...message, from: '5491150299822', button: { payload: `expense:${current.id}:reject:${current.approvalToken}` } });
  assert.equal(saves, 2); assert.equal(current.status, 'rejected'); assert.equal(current.decision.actorId, 'daniela'); assert.equal(current.decision.email, 'difrancesco.daniela@gmail.com');
  assert.equal(await notifications.handleExpenseWhatsAppMessage({ button: { payload: 'confirm_booking' } }), false);
});
test('notification worker selects one recipient, includes both buttons and all data, and never retries ambiguous delivery automatically', async () => {
  for (const scenario of ['whatsapp', 'daniela', 'email', 'timeout', 'deleted', 'payment-macarena', 'payment-daniela', 'payment-ivan', 'payment-cash', 'payment-paid', 'payment-rejected', 'payment-timeout']) {
    const expense = { ...pending(), ...(scenario === 'email' ? { approverId: 'ivan' } : scenario === 'daniela' ? { approverId: 'daniela' } : {}) };
    const paymentNotice = scenario.startsWith('payment-');
    if (scenario === 'deleted') expense.status = 'deleted';
    if (paymentNotice) Object.assign(expense, { status: 'approved', paymentMethod: 'transfer', approverId: scenario.slice(8), decision: { name: 'Socio', at: '2026-11-16T12:00:00Z' }, bank: { holder: 'Titular', taxId: '20123456789', alias: 'cuenta.prueba' } });
    if (scenario === 'payment-cash') expense.paymentMethod = 'cash';
    if (scenario === 'payment-paid') expense.status = 'paid';
    if (scenario === 'payment-rejected') expense.status = 'rejected';
    const statements = [], sent = [];
    const db = { execute: async (sql, values) => {
      statements.push({ sql, values });
      if (sql.startsWith('SELECT expense_id')) return [sql.includes('admin_expense_payment_notifications') === paymentNotice ? [{ expense_id: expense.id }] : []];
      return [{ affectedRows: 1 }];
    } };
    const notifications = await load('../app/lib/expenses/notifications.mjs', {
      nodemailer: { default: { createTransport: () => ({ sendMail: async mail => { if (scenario === 'payment-timeout') throw Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }); sent.push(mail); return { accepted: [mail.to], messageId: 'smtp-id' }; }, close() {} }) } },
      sharp: { default: () => { throw Error('No image expected'); } }, 'node:crypto': { timingSafeEqual: () => false },
      '../dashboard/database.mjs': { getDashboardDatabasePool: () => db },
      '../adminPermissions.mjs': { PARTNERS, PEOPLE: [...EMPLOYEES, ...PARTNERS] },
      './repository.mjs': { validExpenseId: () => true, findExpense: async () => expense, changeExpense: async () => {} },
      './files.mjs': { readAttachment: async () => { throw Error('No attachment expected'); } }, './model.mjs': model,
      './config.mjs': { notificationEnabled: () => true },
    }, {
      process: { env: { EXPENSE_NOTIFICATIONS_ENABLED: 'true', WHATSAPP_ACCESS_TOKEN: 'test-token', WHATSAPP_PHONE_NUMBER_ID: 'test-number', EXPENSE_WHATSAPP_TEMPLATE: 'solicitud_gasto_v1', SMTP_USER: 'test', SMTP_PASS: 'test' } },
      fetch: async (url, options) => {
        if (scenario === 'timeout') throw new TypeError('connection reset');
        assert.match(url, /test-number\/messages$/);
        sent.push(JSON.parse(options.body)); return Response.json({ messages: [{ id: 'wamid.test' }] });
      },
    });
    await notifications.processExpenseNotifications();
    const final = statements.filter(item => item.sql.startsWith('UPDATE') && item.values?.at(-1) === expense.id).at(-1);
    if (['deleted', 'payment-cash', 'payment-paid', 'payment-rejected'].includes(scenario)) {
      assert.match(final.sql, /state = 'skipped'/); assert.equal(sent.length, 0);
    } else if (scenario === 'timeout' || scenario === 'payment-timeout') {
      assert.equal(final.values[0], 1); // uncertain => no automatic retry
      assert.match(final.sql, /uncertain/); assert.equal(sent.length, 0);
    } else {
      assert.match(final.sql, /state = 'sent'/); assert.equal(sent.length, 1);
      if (scenario === 'whatsapp' || scenario === 'daniela') {
        assert.equal(sent[0].to, scenario === 'daniela' ? '5491150299822' : '5491136662157');
        const components = sent[0].template.components;
        assert.equal(components[0].parameters.length, 14);
        assert.equal(components[0].parameters[0].text, '17');
        assert.equal(components[0].parameters[3].text, expense.provider);
        assert.match(components[1].parameters[0].payload, /:approve:/);
        assert.match(components[2].parameters[0].payload, /:reject:/);
      } else {
        assert.equal(sent[0].to, 'ivan.gamehouse1022@gmail.com');
        assert.match(sent[0].subject, paymentNotice ? /Transferencia aprobada pendiente de pago 17:/ : /Solicitud de gasto 17:/);
        assert.match(sent[0].text, /Solicitud: 17/);
        assert.match(sent[0].html, paymentNotice ? /Ver gasto y registrar pago/ : /Revisar solicitud/);
        if (paymentNotice) { assert.match(sent[0].text, /cuenta.prueba/); assert.match(sent[0].html, /Aprobado por: Socio/); assert.doesNotMatch(sent[0].html, /para aprobar o rechazar/); }
        assert.ok(sent[0].text.includes('/es/admin?expense=' + expense.id));
        assert.doesNotMatch(sent[0].html, /action=approve/);
      }
    }
  }
});
