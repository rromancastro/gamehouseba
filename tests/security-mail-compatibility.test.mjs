import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';
import nodemailer from 'nodemailer';
import { PARTNERS, PEOPLE } from '../app/lib/adminPermissions.mjs';
import * as model from '../app/lib/expenses/model.mjs';

async function load(file, mocks, globals) {
  const context = createContext({ Buffer, URL, Response, FormData, Blob, AbortSignal, console, ...globals });
  const target = new SourceTextModule(await readFile(new URL(file, import.meta.url), 'utf8'), { context });
  await target.link(async name => {
    assert.ok(mocks[name], 'Unexpected dependency ' + name);
    const dependency = new SyntheticModule(Object.keys(mocks[name]), function () {
      for (const [key, value] of Object.entries(mocks[name])) this.setExport(key, value);
    }, { context });
    await dependency.link(() => {}); await dependency.evaluate(); return dependency;
  });
  await target.evaluate(); return target.namespace;
}

// Use Nodemailer's real MIME composer without opening SMTP connections.
function offlineMailer(messages, configurations) {
  return { default: { createTransport(options) {
    configurations.push(options);
    const transport = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' });
    return {
      async sendMail(mail) {
        const result = await transport.sendMail(mail);
        messages.push({ mail, ...result });
        return { ...result, accepted: result.envelope.to };
      },
      close() { transport.close(); },
    };
  } } };
}

const smtp = { SMTP_HOST: 'never-connect.invalid', SMTP_USER: 'sender@example.test', SMTP_PASS: 'test-only', SMTP_ADMIN_EMAIL: 'audit@example.test' };

test('upgraded Nodemailer composes buyer and recipient Gift Card emails with their inline logo', async () => {
  const messages = [], configurations = [];
  const emails = await load('../app/lib/giftCardEmails.js', {
    fs: { readFileSync: () => Buffer.from('test-logo') }, path: { join }, nodemailer: offlineMailer(messages, configurations),
  }, { process: { env: smtp, cwd: () => '/test' } });
  const card = { 'nombre-cliente': '<script>Buyer</script>', 'nombre-destinatario': 'Recipient', 'email-cliente': 'buyer@example.test', 'email-destinatario': 'recipient@example.test', 'codigo-gift-card': 'GH-TEST123', 'fecha-activacion': new Date('2026-11-17T15:00:00Z'), monto: 50000 };
  await emails.sendBuyerGiftCardEmail(card);
  await emails.sendRecipientGiftCardEmail(card);
  assert.equal(configurations.length, 1);
  assert.equal(configurations[0].host, smtp.SMTP_HOST); assert.equal(configurations[0].secure, true);
  assert.equal(configurations[0].auth.user, smtp.SMTP_USER);
  for (const [index, recipient] of ['buyer@example.test', 'recipient@example.test'].entries()) {
    const { mail, envelope, message } = messages[index];
    assert.ok(envelope.to.includes(recipient)); assert.ok(envelope.to.includes(smtp.SMTP_ADMIN_EMAIL));
    assert.equal(envelope.from, smtp.SMTP_USER);
    assert.match(message.toString(), /Content-ID: <game-house-logo>/i);
    assert.match(message.toString(), /Content-Type: multipart\/(alternative|related)/i);
    assert.match(mail.html, /&lt;script&gt;Buyer&lt;\/script&gt;/);
    assert.doesNotMatch(mail.html, /<script>/);
  }
  assert.match(messages[1].mail.text, /GH-TEST123/);
});

test('upgraded Nodemailer composes expense approval and payment notices with their PDF attachment', async () => {
  for (const paymentNotice of [false, true]) {
    const messages = [], configurations = [], statements = [];
    const expense = { id: '6e04aa92-e482-46cc-b2bc-d45e7e54a606', number: '17', date: '2026-11-17', requesterName: 'Empleado', provider: 'Proveedor', concept: 'Materiales', amountCents: 50000, approverId: 'ivan', payerId: 'ivan', paymentMethod: 'transfer', status: paymentNotice ? 'approved' : 'pending', decision: paymentNotice ? { name: 'Socio', at: '2026-11-17T15:00:00Z' } : null, attachment: { name: 'presupuesto.pdf', mime: 'application/pdf' } };
    const db = { execute: async (sql, values) => {
      statements.push({ sql, values });
      if (sql.startsWith('SELECT expense_id')) return [sql.includes('admin_expense_payment_notifications') === paymentNotice ? [{ expense_id: expense.id }] : []];
      return [{ affectedRows: 1 }];
    } };
    const notifications = await load('../app/lib/expenses/notifications.mjs', {
      nodemailer: offlineMailer(messages, configurations), sharp: { default: () => { throw Error('No image expected'); } }, 'node:crypto': { timingSafeEqual: () => false },
      '../dashboard/database.mjs': { getDashboardDatabasePool: () => db },
      '../adminPermissions.mjs': { PARTNERS: PARTNERS.map(person => ({ ...person, destination: person.id + '@example.test' })), PEOPLE },
      './repository.mjs': { validExpenseId: () => true, findExpense: async () => expense, changeExpense: async () => {} },
      './files.mjs': { readAttachment: async () => Buffer.from('%PDF-1.7\nTest attachment') }, './model.mjs': model,
      './config.mjs': { notificationEnabled: () => true },
    }, { process: { env: { ...smtp, NEXT_PUBLIC_SITE_URL: 'https://example.test' } }, fetch: async () => { throw Error('No network expected'); } });
    await notifications.processExpenseNotifications();
    assert.equal(messages.length, 1);
    assert.deepEqual(messages[0].envelope.to, ['ivan@example.test']);
    assert.match(messages[0].message.toString(), /Content-Type: application\/pdf/i);
    assert.match(messages[0].message.toString(), /filename=presupuesto.pdf/i);
    assert.ok(messages[0].mail.text.includes('/es/admin?expense=' + expense.id));
    assert.match(messages[0].mail.subject, paymentNotice ? /Transferencia aprobada pendiente de pago/ : /Solicitud de gasto/);
    assert.ok(statements.some(item => item.sql.includes("state = 'sent'")));
  }
});
