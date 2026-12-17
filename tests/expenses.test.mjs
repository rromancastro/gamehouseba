import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { SourceTextModule, SyntheticModule, createContext } from 'node:vm';
import { EMPLOYEES, PARTNERS, adminIdentity, adminPermissions } from '../app/lib/adminPermissions.mjs';
import * as model from '../app/lib/expenses/model.mjs';
import { attachmentType, limitedFormData, saveAttachment, readAttachment, removeAttachment, MAX_ATTACHMENT_BYTES } from '../app/lib/expenses/files.mjs';
import { notificationEnabled } from '../app/lib/expenses/config.mjs';
const employee = { ...EMPLOYEES[0], role: 'employee' };
const maca = { ...PARTNERS[1], role: 'partner' };
const ivan = { ...PARTNERS[0], role: 'partner' };
const fixture = overrides => ({ provider: 'Ferretería', concept: 'Materiales', amount: '45000.15', approverId: 'macarena', payerId: 'flor', paymentMethod: 'cash', ...overrides });
const receipt = { key: 'b96ab304-b16f-4ba2-aeef-71b5b90966fb.jpg', mime: 'image/jpeg', name: 'ticket.jpg', size: 4 };
const heicBytes = Buffer.from('00000018667479706865696300000000686569636d696631', 'hex');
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
test('employees and partners keep their agreed menus and all receive venue hours', () => {
  for (const employee of EMPLOYEES) {
    const permissions = adminPermissions(employee.email);
    for (const permission of ['reservas', 'gift-cards', 'whatsapp', 'popup', 'expenses', 'horarios']) assert.ok(permissions.includes(permission));
    assert.equal(permissions.includes('precios'), ['emi', 'lucas'].includes(employee.id));
  }
  assert.deepEqual(adminPermissions('gamehouse@admin.com'), ['reservas', 'gift-cards', 'whatsapp', 'popup', 'precios', 'expenses', 'horarios', 'cumpleanios']);
  assert.deepEqual(adminPermissions('ivan.gamehouse1022@gmail.com'), ['expenses', 'horarios', 'cumpleanios']);
  assert.deepEqual(adminPermissions('difrancesco.daniela@gmail.com'), ['expenses', 'horarios', 'cumpleanios']);
  assert.equal(adminIdentity('difrancesco.daniela@gmail.com', '').id, 'daniela');
  assert.deepEqual(adminPermissions('daniela@example.com', 'daniela@example.com'), ['expenses', 'horarios', 'cumpleanios']);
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
test('approval comments are optional, validated and preserved after payment', () => {
  const request = pending(), at = new Date('2026-11-12T15:00:00Z');
  for (const input of [{}, { comment: '' }, { comment: '  \n  ' }]) {
    const approved = model.transitionExpense(request, 'approve', maca, input, at);
    assert.equal(approved.status, 'approved'); assert.equal(approved.decision.comment, undefined);
  }
  const approved = model.transitionExpense(request, 'approve', maca, { comment: '  Comprar materiales\nGuardar el ticket.  ' }, at);
  assert.equal(approved.decision.comment, 'Comprar materiales\nGuardar el ticket.');
  const paid = model.transitionExpense(approved, 'pay', ivan, { paidBy: 'flor', paidDate: '2026-11-12', comment: 'No reemplazar' }, at);
  assert.deepEqual(paid.decision, approved.decision);
  assert.equal(model.transitionExpense(request, 'approve', maca, { comment: 'a'.repeat(1000) }, at).decision.comment.length, 1000);
  for (const comment of ['a'.repeat(1001), null, 42, {}, ['texto']]) {
    assert.throws(() => model.transitionExpense(request, 'approve', maca, { comment }, at), error => error.status === 400 && /Comentario de aprobación/.test(error.message));
  }
  assert.equal(model.transitionExpense(request, 'reject', maca, { comment: 'Solo al aprobar' }, at).decision.comment, undefined);
  assert.throws(() => model.transitionExpense(approved, 'approve', maca, { comment: 'Editar' }, at), error => error.status === 409);
});

test('approval API saves the optional comment with the authenticated decision', async () => {
  let identity = maca, current = pending(), saves = 0;
  const route = await load('../app/api/admin/expenses/[id]/route.js', {
    '@/app/lib/expenses/auth': { expenseIdentity: async () => identity, expenseFailure: error => Response.json({ error: error.message }, { status: error.status || 500 }), expenseJson: req => req.json() },
    '@/app/lib/expenses/model.mjs': model,
    '@/app/lib/expenses/repository.mjs': {
      findExpense: async () => current, publicExpense: value => value,
      changeExpense: async (_id, action, actor, input) => { const updated = model.transitionExpense(current, action, actor, input); current = updated; saves++; return updated; },
    },
    '@/app/lib/expenses/notifications.mjs': { retryExpenseNotification: async () => {} },
    '@/app/lib/expenses/files.mjs': { limitedFormData, saveAttachment: async () => {}, removeAttachment: async () => {} },
  });
  const url = 'https://test/api/admin/expenses/' + current.id, context = { params: Promise.resolve({ id: current.id }) };
  const approve = data => route.PATCH(new Request(url, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'approve', ...data }) }), context);
  for (const actor of [employee, ivan]) {
    identity = actor; assert.equal((await approve({ comment: 'Sin permiso' })).status, 403);
  }
  assert.equal(saves, 0); identity = maca;
  assert.equal((await approve({ comment: 'x'.repeat(1001) })).status, 400); assert.equal(saves, 0);
  const response = await approve({ comment: '  Aprobado para mantenimiento.\nConservar factura.  ', channel: 'whatsapp', actorId: 'ivan' });
  assert.equal(response.status, 200);
  const decision = (await response.json()).expense.decision;
  assert.equal(decision.comment, 'Aprobado para mantenimiento.\nConservar factura.');
  assert.equal(decision.actorId, maca.id); assert.equal(decision.channel, 'web');
  const detail = await route.GET(new Request(url), context);
  assert.equal((await detail.json()).expense.decision.comment, decision.comment);
  assert.equal((await approve({ comment: 'Cambiar comentario' })).status, 409); assert.equal(saves, 1);
  current = pending();
  assert.equal((await approve({})).status, 200); assert.equal(current.decision.comment, undefined);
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
  assert.equal(model.transitionExpense(approved, 'pay', employee, { receipt, paidBy: 'flor', paidDate: '2026-11-12' }, new Date('2026-11-12T16:00:00Z')).payment.recordedBy, 'flor');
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
  assert.throws(() => model.transitionExpense(request, 'pay', employee, { receipt, paidDate: '2026-11-12' }), error => error.status === 409);
  assert.throws(() => model.transitionExpense(approved, 'pay', employee, { paidDate: '2026-11-12' }), /comprobante/);
  assert.throws(() => model.transitionExpense({ ...approved, attachment: receipt }, 'pay', employee, { paidDate: '2026-11-12' }), /comprobante/);
  for (const mime of ['application/pdf', 'image/heic', 'application/octet-stream']) {
    assert.equal(model.transitionExpense(approved, 'pay', employee, { receipt: { ...receipt, mime }, paidDate: '2026-11-12' }, new Date('2026-11-12T16:00:00Z')).status, 'paid');
  }
  const paid = model.transitionExpense(approved, 'pay', employee, { receipt, paidDate: '2026-11-12' }, new Date('2026-11-12T16:00:00Z'));
  assert.equal(paid.payment.paidBy, 'flor'); assert.equal(paid.payment.recordedBy, 'flor');
  assert.deepEqual(paid.payment.receipt, receipt);
});
test('DELETE API rejects employees before storage and permits each partner', async () => {
  let identity = employee, calls = 0;
  const route = await load('../app/api/admin/expenses/[id]/route.js', {
    '@/app/lib/expenses/auth': { expenseIdentity: async () => identity, expenseFailure: error => Response.json({ error: error.message }, { status: error.status || 500 }), expenseJson: async () => ({}) },
    '@/app/lib/expenses/model.mjs': model,
    '@/app/lib/expenses/repository.mjs': { findExpense: async () => pending(), publicExpense: value => value, changeExpense: async (id, action, actor) => { calls++; assert.equal(id, pending().id); return model.transitionExpense(pending(), action, actor); } },
    '@/app/lib/expenses/notifications.mjs': { retryExpenseNotification: async () => {} },
    '@/app/lib/expenses/files.mjs': { limitedFormData, saveAttachment: async () => {}, removeAttachment: async () => {} },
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
  const emi = { ...EMPLOYEES[1], role: 'employee' }, record = { ...pending(), attachment: { name: 'presupuesto.pdf', mime: 'application/pdf' }, payment: { receipt } };
  let identity = emi, reads = 0;
  const mocks = {
    '@/app/lib/expenses/auth': { expenseIdentity: async () => identity, expenseFailure: error => Response.json({ error: error.message }, { status: error.status || 500 }), expenseJson: async () => ({}) },
    '@/app/lib/expenses/model.mjs': model,
    '@/app/lib/expenses/repository.mjs': { findExpense: async (_id, options) => { assert.equal(options.identity, identity); if (!model.canViewExpense(record, identity)) throw new model.ExpenseError('No encontrada.', 404); return record; }, publicExpense: value => ({ requesterId: value.requesterId }), changeExpense: async () => {} },
    '@/app/lib/expenses/notifications.mjs': { retryExpenseNotification: async () => {} },
    '@/app/lib/expenses/files.mjs': { limitedFormData, saveAttachment: async () => {}, removeAttachment: async () => {}, readAttachment: async () => { reads++; return Buffer.from('%PDF-1.7'); } },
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
  const download = await load('../app/api/admin/expenses/[id]/attachment/route.js', mocks);
  const context = { params: Promise.resolve({ id: record.id }) };
  identity = emi; reads = 0;
  assert.equal((await download.GET(new Request('https://test?kind=payment'), context)).status, 404); assert.equal(reads, 0);
  for (const actor of [employee, maca]) {
    identity = actor;
    const response = await download.GET(new Request('https://test?kind=payment'), context);
    assert.equal(response.status, 200); assert.equal(response.headers.get('content-type'), 'image/jpeg');
  }
  record.attachment = { name: 'comprobante "cámara".xlsx', mime: 'application/octet-stream' };
  const opaque = await download.GET(new Request('https://test'), context);
  assert.equal(opaque.headers.get('content-type'), 'application/octet-stream');
  assert.match(opaque.headers.get('content-disposition'), /^attachment;/);
  assert.ok(opaque.headers.get('content-disposition').includes(encodeURIComponent(record.attachment.name)));
  assert.equal(opaque.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(opaque.headers.get('cache-control'), 'private, no-store');
});
test('attachment signatures identify images and PDF; unknown and active formats remain opaque downloads', async () => {
  assert.equal(attachmentType(Buffer.from('%PDF-1.7')).mime, 'application/pdf');
  assert.equal(attachmentType(Buffer.from([255, 216, 255, 0])).mime, 'image/jpeg');
  assert.equal(attachmentType(heicBytes).mime, 'image/heic');
  const compatibleBrand = Buffer.from(heicBytes); compatibleBrand.write('mif1', 8); compatibleBrand.write('heix', 16);
  assert.equal(attachmentType(compatibleBrand).mime, 'image/heic');
  compatibleBrand.write('mif1', 16);
  assert.equal(attachmentType(compatibleBrand).mime, 'image/heif');
  compatibleBrand.write('avif', 16);
  assert.equal(attachmentType(compatibleBrand).mime, 'image/avif');
  assert.equal(attachmentType(Buffer.from('GIF89a')).mime, 'image/gif');
  for (const bytes of [Buffer.from('<script>alert(1)</script>'), Buffer.from('PK\x03\x04document'), Buffer.from('otro formato')]) {
    assert.deepEqual(attachmentType(bytes), { mime: 'application/octet-stream', extension: 'bin' });
  }
  await assert.rejects(limitedFormData(new Request('https://test', { method: 'POST', headers: { 'content-length': String(11 * 1024 * 1024) }, body: 'x' })), /tamaño/);
});

test('private storage preserves any file format and filename, enforces size and prevents path traversal', async () => {
  const previous = process.env.EXPENSE_UPLOAD_DIR, directory = await mkdtemp(path.join(tmpdir(), 'gamehouse-attachments-'));
  process.env.EXPENSE_UPLOAD_DIR = directory;
  const stored = [];
  try {
    for (const [name, bytes, mime] of [['cámara.HEIC', heicBytes, 'image/heic'], ['ticket.pdf', Buffer.from('%PDF-1.7'), 'application/pdf'], ['planilla.xlsx', Buffer.from('PK\x03\x04'), 'application/octet-stream'], ['foto.jpg', Buffer.from('<script>untrusted</script>'), 'application/octet-stream']]) {
      const file = await saveAttachment(new File([bytes], name, { type: 'image/jpeg' }));
      stored.push(file);
      assert.equal(file.mime, mime); assert.equal(file.name, name);
      assert.deepEqual(await readAttachment(file), bytes);
    }
    await assert.rejects(saveAttachment(new File([], 'empty.heic')), /vacío/);
    await assert.rejects(saveAttachment(new File([new Uint8Array(MAX_ATTACHMENT_BYTES + 1)], 'large.heic')), error => error.status === 413);
    assert.throws(() => readAttachment({ key: '../outside.bin' }), error => error.status === 404);
    assert.throws(() => readAttachment({ key: 'a'.repeat(36) + '.bin' }), error => error.status === 404);
  } finally {
    try { for (const file of stored) await removeAttachment(file); await rmdir(directory); }
    finally { if (previous === undefined) delete process.env.EXPENSE_UPLOAD_DIR; else process.env.EXPENSE_UPLOAD_DIR = previous; }
  }
});

test('cash payment API requires a new receipt in any format, ignores forged metadata and cleans up failed uploads', async () => {
  const approved = model.transitionExpense(pending(), 'approve', maca);
  let identity = employee, stored = 0, removed = 0, saved = 0, failure;
  const route = await load('../app/api/admin/expenses/[id]/route.js', {
    '@/app/lib/expenses/auth': { expenseIdentity: async () => identity, expenseFailure: error => Response.json({ error: error.message }, { status: error.status || 500 }), expenseJson: req => req.json() },
    '@/app/lib/expenses/model.mjs': model,
    '@/app/lib/expenses/repository.mjs': {
      findExpense: async (_id, { identity: actor }) => { if (!model.canViewExpense(approved, actor)) throw new model.ExpenseError('No encontrada.', 404); return approved; },
      publicExpense: value => value,
      changeExpense: async (_id, action, actor, input) => { if (failure) throw failure; const result = model.transitionExpense(approved, action, actor, input); saved++; return result; },
    },
    '@/app/lib/expenses/notifications.mjs': { retryExpenseNotification: async () => {} },
    '@/app/lib/expenses/files.mjs': {
      limitedFormData,
      saveAttachment: async file => { const type = attachmentType(Buffer.from(await file.arrayBuffer())); stored++; return { ...receipt, mime: type.mime }; },
      removeAttachment: async () => { removed++; },
    },
  });
  const context = { params: Promise.resolve({ id: approved.id }) }, url = 'https://test/api/admin/expenses/' + approved.id;
  const data = { action: 'pay', paidDate: model.businessDate(), paidBy: 'flor' };
  const multipart = (bytes, type = 'image/jpeg') => {
    const body = new FormData(); body.set('data', JSON.stringify(data));
    if (bytes) body.set('receipt', new Blob([bytes], { type }), 'ticket.jpg');
    return new Request(url, { method: 'PATCH', body });
  };
  const forged = new Request(url, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...data, receipt }) });
  assert.equal((await route.PATCH(forged, context)).status, 400); assert.equal(saved, 0);
  assert.equal((await route.PATCH(multipart(), context)).status, 400);
  const photo = Buffer.from([255, 216, 255, 0]);
  identity = { ...EMPLOYEES[1], role: 'employee' };
  const before = stored;
  assert.equal((await route.PATCH(multipart(photo), context)).status, 404); assert.equal(stored, before);
  identity = employee;
  failure = new model.ExpenseError('Ya pagado.', 409);
  assert.equal((await route.PATCH(multipart(photo), context)).status, 409); assert.equal(removed, 1);
  failure = Object.assign(new Error('Commit sin confirmar'), { mayHaveCommitted: true });
  assert.equal((await route.PATCH(multipart(photo), context)).status, 500); assert.equal(removed, 1);
  failure = null;
  const response = await route.PATCH(multipart(photo), context);
  assert.equal(response.status, 200); assert.equal(saved, 1);
  assert.equal((await response.json()).expense.payment.receipt.name, 'ticket.jpg');
  for (const [bytes, mime] of [[heicBytes, 'image/heic'], ['%PDF-1.7', 'application/pdf'], ['<html>', 'application/octet-stream']]) {
    const accepted = await route.PATCH(multipart(bytes, 'image/jpeg'), context);
    assert.equal(accepted.status, 200); assert.equal((await accepted.json()).expense.payment.receipt.mime, mime);
  }
  assert.equal(saved, 4);
});
test('WhatsApp checks sender, per-request token and chosen approver, acknowledges duplicates', async () => {
  let current = pending(), saves = 0;
  const prompts = new Map(), sent = [];
  const crypto = await import('node:crypto');
  const notifications = await load('../app/lib/expenses/notifications.mjs', {
    nodemailer: { default: {} }, sharp: { default: () => {} }, 'node:crypto': { timingSafeEqual: crypto.timingSafeEqual },
    '../dashboard/database.mjs': { getDashboardDatabasePool: () => ({ execute: async (sql, values) => {
      if (sql.startsWith('INSERT INTO admin_expense_whatsapp_comments')) { prompts.set(values[0], { expense_id: values[1], sender: values[2], approval_token: values[3] }); return [{}]; }
      assert.match(sql, /INTERVAL 24 HOUR/);
      const prompt = prompts.get(values[0]);
      return [[prompt?.sender === values[1] ? prompt : undefined]];
    } }) },
    '../adminPermissions.mjs': { PARTNERS, PEOPLE: [...EMPLOYEES, ...PARTNERS] },
    './repository.mjs': { validExpenseId: id => id === current.id, findExpense: async () => current, changeExpense: async (id, action, actor, input, verify) => { assert.equal(id, current.id); verify(current); current = model.transitionExpense(current, action, actor, input); saves++; } },
    './files.mjs': { readAttachment: async () => {} }, './model.mjs': model,
    './config.mjs': { notificationEnabled },
  }, { fetch: async (_url, options) => { sent.push(JSON.parse(options.body)); return Response.json({ messages: [{ id: 'prompt-' + sent.length }] }); } });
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
  current = pending();
  const commentButton = { ...message, button: { payload: `expense:${current.id}:approve_comment:${current.approvalToken}` } };
  await notifications.handleExpenseWhatsAppMessage({ ...commentButton, from: '5491150299822' });
  await notifications.handleExpenseWhatsAppMessage({ ...commentButton, button: { payload: `expense:${current.id}:approve_comment:${'b'.repeat(48)}` } });
  assert.equal(sent.length, 0);
  await notifications.handleExpenseWhatsAppMessage(commentButton);
  assert.equal(current.status, 'pending'); assert.equal(saves, 2);
  assert.match(sent[0].text.body, /Solicitud de gasto 17/);
  const reply = { from: message.from, id: 'comment-reply', context: { id: 'prompt-1' }, text: { body: '  Pedir factura.  ' } };
  assert.equal(await notifications.handleExpenseWhatsAppMessage({ ...reply, context: undefined }), false);
  assert.equal(await notifications.handleExpenseWhatsAppMessage({ ...reply, from: '5491150299822' }), false);
  assert.equal(await notifications.handleExpenseWhatsAppMessage({ ...reply, context: { id: 'unknown' } }), false);
  for (const body of ['', 'x'.repeat(1001)]) {
    await notifications.handleExpenseWhatsAppMessage({ ...reply, text: { body } }); assert.equal(saves, 2);
  }
  await notifications.handleExpenseWhatsAppMessage(reply);
  assert.equal(current.status, 'approved'); assert.equal(saves, 3);
  assert.equal(current.decision.comment, 'Pedir factura.');
  assert.equal(current.decision.channel, 'whatsapp');
  await notifications.handleExpenseWhatsAppMessage(reply); assert.equal(saves, 3);
  const sentCount = sent.length;
  await notifications.handleExpenseWhatsAppMessage(commentButton); assert.equal(sent.length, sentCount);
});
test('notification worker selects one recipient, includes both buttons and all data, and never retries ambiguous delivery automatically', async () => {
  for (const scenario of ['whatsapp', 'whatsapp-comments', 'whatsapp-heic', 'whatsapp-bin', 'whatsapp-bad-image', 'daniela', 'email', 'email-bin', 'timeout', 'deleted', 'payment-macarena', 'payment-daniela', 'payment-ivan', 'payment-cash', 'payment-paid', 'payment-rejected', 'payment-timeout']) {
    const expense = { ...pending(), ...(scenario.startsWith('email') ? { approverId: 'ivan' } : scenario === 'daniela' ? { approverId: 'daniela' } : {}) };
    const paymentNotice = scenario.startsWith('payment-');
    if (scenario.startsWith('whatsapp-') && scenario !== 'whatsapp-comments') expense.attachment = { name: 'comprobante.' + scenario.slice(9), mime: scenario === 'whatsapp-heic' ? 'image/heic' : scenario === 'whatsapp-bin' ? 'application/octet-stream' : 'image/jpeg' };
    if (scenario === 'email-bin') expense.attachment = { name: 'comprobante.xlsx', mime: 'application/octet-stream' };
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
      './files.mjs': { readAttachment: async () => { if (scenario === 'whatsapp-bad-image') return Buffer.from('bad image'); throw Error('No attachment expected'); } }, './model.mjs': model,
      './config.mjs': { notificationEnabled: () => true },
    }, {
      process: { env: { EXPENSE_WHATSAPP_COMMENTS_ENABLED: scenario === 'whatsapp-comments' ? 'true' : 'false', EXPENSE_NOTIFICATIONS_ENABLED: 'true', WHATSAPP_ACCESS_TOKEN: 'test-token', WHATSAPP_PHONE_NUMBER_ID: 'test-number', EXPENSE_WHATSAPP_TEMPLATE: 'solicitud_gasto_v1', SMTP_USER: 'test', SMTP_PASS: 'test' } },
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
      if (scenario === 'whatsapp' || scenario.startsWith('whatsapp-') || scenario === 'daniela') {
        assert.equal(sent[0].to, scenario === 'daniela' ? '5491150299822' : '5491136662157');
        const components = sent[0].template.components;
        assert.equal(components[0].parameters.length, 14);
        assert.equal(components[0].parameters[0].text, '17');
        assert.equal(components[0].parameters[3].text, expense.provider);
        assert.match(components[1].parameters[0].payload, /:approve:/);
        assert.match(components[2].parameters[0].payload, /:reject:/);
        if (scenario === 'whatsapp-comments') { assert.equal(components[3].index, '2'); assert.match(components[3].parameters[0].payload, /:approve_comment:/); } else assert.equal(components.length, 3);
        if (expense.attachment) {
          assert.equal(sent[0].template.name, 'solicitud_gasto_v1');
          assert.equal(components.some(item => item.type === 'header'), false);
          assert.ok(components[0].parameters[13].text.includes('/es/admin?expense=' + expense.id));
        }
      } else {
        assert.equal(sent[0].to, 'ivan.gamehouse1022@gmail.com');
        assert.match(sent[0].subject, paymentNotice ? /Transferencia aprobada pendiente de pago 17:/ : /Solicitud de gasto 17:/);
        assert.match(sent[0].text, /Solicitud: 17/);
        assert.match(sent[0].html, paymentNotice ? /Ver gasto y registrar pago/ : /Revisar solicitud/);
        if (paymentNotice) { assert.match(sent[0].text, /cuenta.prueba/); assert.match(sent[0].html, /Aprobado por: Socio/); assert.doesNotMatch(sent[0].html, /para aprobar o rechazar/); }
        assert.ok(sent[0].text.includes('/es/admin?expense=' + expense.id));
        assert.doesNotMatch(sent[0].html, /action=approve/);
        if (scenario === 'email-bin') { assert.equal(sent[0].attachments.length, 0); assert.match(sent[0].text, /comprobante.xlsx/); }
      }
    }
  }
});
