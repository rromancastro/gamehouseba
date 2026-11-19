import nodemailer from 'nodemailer';
import sharp from 'sharp';
import { timingSafeEqual } from 'node:crypto';
import { getDashboardDatabasePool } from '../dashboard/database.mjs';
import { PARTNERS, PEOPLE } from '../adminPermissions.mjs';
import { findExpense, changeExpense, validExpenseId } from './repository.mjs';
import { readAttachment } from './files.mjs';
import { PAYMENT_METHODS, ExpenseError, APPROVAL_COMMENT_MAX_LENGTH } from './model.mjs';
import { notificationEnabled } from './config.mjs';
export { notificationEnabled } from './config.mjs';
// Production routing: use each selected partner's real destination.
export const EXPENSE_TEST_RECIPIENTS = null;
const money = cents => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(cents / 100);
const person = id => PEOPLE.find(item => item.id === id)?.name || id;
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export function expenseFields(expense) {
  return [expense.number || expense.id, expense.date, expense.requesterName, expense.provider, expense.concept, money(expense.amountCents), person(expense.approverId), PAYMENT_METHODS[expense.paymentMethod] + (expense.otherPayment ? ': ' + expense.otherPayment : ''), person(expense.payerId), expense.bank?.holder || 'No corresponde', expense.bank?.taxId || 'No corresponde', expense.bank?.account || 'No informado', expense.bank?.alias || 'No informado', expense.attachment?.name || 'Sin adjunto'];
}
export function expenseLink(expense) {
  const base = new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://gamehouseba.com');
  return new URL('/es/admin?expense=' + expense.id, base).href;
}
class DeliveryError extends Error {
  constructor(code, uncertain = false, retryable = false) { super(code); this.uncertain = uncertain; this.retryable = retryable; }
}
async function metaRequest(suffix, body, isMessage = false) {
  let response;
  try {
    response = await fetch(`https://graph.facebook.com/${process.env.WHATSAPP_GRAPH_VERSION || 'v23.0'}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/${suffix}`, {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`, ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }) },
      body: body instanceof FormData ? body : JSON.stringify(body), signal: AbortSignal.timeout(25000),
    });
  } catch { throw new DeliveryError('NETWORK_ERROR', isMessage, !isMessage); }
  if (!response.ok) throw new DeliveryError('META_HTTP_' + response.status, false, response.status === 429 || response.status >= 500);
  try { return await response.json(); } catch { throw new DeliveryError('INVALID_META_RESPONSE', isMessage, !isMessage); }
}
async function sendWhatsApp(expense, partner) {
  if (!process.env.WHATSAPP_ACCESS_TOKEN || !process.env.WHATSAPP_PHONE_NUMBER_ID) throw new DeliveryError('WHATSAPP_NOT_CONFIGURED');
  let headerType = '', media;
  if (expense.attachment) {
    headerType = expense.attachment.mime === 'application/pdf' ? 'document' : ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/tiff'].includes(expense.attachment.mime) ? 'image' : '';
  }
  if (expense.attachment && headerType) {
    let bytes = await readAttachment(expense.attachment), mime = expense.attachment.mime;
    if (headerType === 'image') {
      try {
        bytes = await sharp(bytes, { limitInputPixels: 40000000 }).rotate().resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
        mime = 'image/jpeg';
      } catch {
        // The request remains reviewable even if a photo cannot be decoded for WhatsApp.
        headerType = '';
      }
    }
    if (headerType) {
      const upload = new FormData(); upload.set('messaging_product', 'whatsapp'); upload.set('type', mime);
      upload.set('file', new Blob([bytes], { type: mime }), headerType === 'document' ? 'comprobante.pdf' : 'comprobante.jpg');
      const result = await metaRequest('media', upload);
      if (!result.id) throw new DeliveryError('MEDIA_UPLOAD_FAILED');
      media = { type: headerType, [headerType]: { id: result.id, ...(headerType === 'document' ? { filename: expense.attachment.name } : {}) } };
    }
  }
  const template = headerType === 'document' ? process.env.EXPENSE_WHATSAPP_DOCUMENT_TEMPLATE : headerType === 'image' ? process.env.EXPENSE_WHATSAPP_IMAGE_TEMPLATE : process.env.EXPENSE_WHATSAPP_TEMPLATE;
  if (!template) throw new DeliveryError('TEMPLATE_NOT_CONFIGURED');
  const fields = expenseFields(expense);
  if (expense.attachment && !headerType) fields[13] += ' · Ver en el panel: ' + expenseLink(expense);
  const components = [
    ...(media ? [{ type: 'header', parameters: [media] }] : []),
    { type: 'body', parameters: fields.map(value => ({ type: 'text', text: String(value).replace(/\s+/g, ' ') })) },
    ...['approve', 'reject', ...(process.env.EXPENSE_WHATSAPP_COMMENTS_ENABLED === 'true' ? ['approve_comment'] : [])].map((action, index) => ({ type: 'button', sub_type: 'quick_reply', index: String(index), parameters: [{ type: 'payload', payload: `expense:${expense.id}:${action}:${expense.approvalToken}` }] })),
  ];
  const result = await metaRequest('messages', { messaging_product: 'whatsapp', to: EXPENSE_TEST_RECIPIENTS?.whatsapp || partner.destination, type: 'template', template: { name: template, language: { code: process.env.EXPENSE_WHATSAPP_LANGUAGE || 'es_AR' }, components } }, true);
  if (!result.messages?.[0]?.id) throw new DeliveryError('MESSAGE_ID_MISSING', true);
  return result.messages[0].id;
}
async function sendEmail(expense, partner, paymentNotice = false) {
  const { SMTP_USER: user, SMTP_PASS: pass } = process.env;
  if (!user || !pass) throw new DeliveryError('SMTP_NOT_CONFIGURED');
  const port = Number(process.env.SMTP_PORT || 465);
  const transporter = nodemailer.createTransport({ host: process.env.SMTP_HOST || 'smtp.gmail.com', port, secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465, auth: { user, pass }, connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 25000 });
  const labels = ['Solicitud', 'Fecha', 'Solicitante', 'Proveedor', 'Concepto', 'Importe (ARS)', 'Autoriza', 'Forma de pago', 'Responsable del pago', 'Titular', 'CUIT/CUIL', 'CBU/CVU', 'Alias', 'Adjunto'];
  const fields = expenseFields(expense), link = expenseLink(expense);
  const title = paymentNotice ? 'Transferencia aprobada pendiente de pago' : 'Solicitud de gasto';
  const button = paymentNotice ? 'Ver gasto y registrar pago' : 'Revisar solicitud';
  const instruction = paymentNotice ? 'Realizá la transferencia y luego ingresá al panel para marcar la solicitud como pagada. El enlace no registra el pago automáticamente.' : 'Ingresá con tu usuario para aprobar o rechazar. El enlace no registra ninguna decisión automáticamente.';
  const approval = paymentNotice ? 'Aprobado por: ' + (expense.decision?.name || person(expense.approverId)) + '. Fecha de aprobación: ' + (expense.decision?.at || '') : '';
  const text = labels.map((label, index) => `${label}: ${fields[index]}`).join('\n');
  let result;
  try {
    result = await transporter.sendMail({
      from: process.env.SMTP_FROM || `Game House <${user}>`, to: EXPENSE_TEST_RECIPIENTS?.email || partner.destination,
      messageId: `<expense-${paymentNotice ? 'payment-' : ''}${expense.id}@gamehouseba.com>`, subject: `${paymentNotice ? title : 'Solicitud de gasto'} ${expense.number || expense.id}: ${expense.provider} — ${money(expense.amountCents)}`,
      text: [title, approval, text, instruction, button + ': ' + link].filter(Boolean).join('\n\n'),
      html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:20px;color:#172d27"><h1 style="font-size:24px">${title}</h1><p>${escapeHtml(approval)}</p>${labels.map((label, index) => `<p style="overflow-wrap:anywhere"><strong>${label}:</strong> ${escapeHtml(fields[index])}</p>`).join('')}<p><a href="${escapeHtml(link)}" style="display:inline-block;padding:16px 24px;background:#174d3b;color:white;border-radius:8px;text-decoration:none">${button}</a></p><p>${instruction}</p></div>`,
      attachments: expense.attachment && expense.attachment.mime !== 'application/octet-stream' ? [{ filename: expense.attachment.name, content: await readAttachment(expense.attachment), contentType: expense.attachment.mime }] : [],
    });
  } catch (error) {
    // SMTP timeouts may happen after acceptance: never resend those automatically.
    throw new DeliveryError('SMTP_' + (['EAUTH', 'EENVELOPE', 'ECONNECTION', 'ETIMEDOUT'].includes(error.code) ? error.code : 'ERROR'), !['EAUTH', 'EENVELOPE', 'ECONNECTION'].includes(error.code), error.code === 'ECONNECTION');
  } finally { transporter.close(); }
  if (!result.accepted?.length) throw new DeliveryError('SMTP_NOT_ACCEPTED');
  return result.messageId;
}
export async function processExpenseNotifications(options = {}) {
  if (!notificationEnabled()) return { disabled: true };
  const approval = await processNotificationQueue(options, false);
  const payment = await processNotificationQueue(options, true);
  return { processed: approval.processed + payment.processed };
}
async function processNotificationQueue({ id, limit = 5 }, paymentNotice) {
  if (!notificationEnabled()) return { disabled: true };
  const table = paymentNotice ? 'admin_expense_payment_notifications' : 'admin_expense_notifications';
  const db = getDashboardDatabasePool();
  // A crashed sender may already have delivered a message. Require review instead of duplicating it.
  await db.execute(`UPDATE ${table} SET state = 'uncertain', last_error = 'SENDER_INTERRUPTED', updated_at = UTC_TIMESTAMP(3) WHERE state = 'sending' AND locked_at < DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 10 MINUTE)`);
  const [rows] = await db.execute(`SELECT expense_id FROM ${table} WHERE state = 'queued' AND next_attempt_at <= UTC_TIMESTAMP(3)` + (id ? ' AND expense_id = ?' : '') + ' ORDER BY next_attempt_at LIMIT ' + Math.min(limit, 20), id ? [id] : []);
  for (const row of rows) {
    const [claim] = await db.execute(`UPDATE ${table} SET state = 'sending', attempts = attempts + 1, locked_at = UTC_TIMESTAMP(3), updated_at = UTC_TIMESTAMP(3) WHERE expense_id = ? AND state = 'queued'`, [row.expense_id]);
    if (!claim.affectedRows) continue;
    try {
      const expense = await findExpense(row.expense_id, { includeDeleted: true });
      if (paymentNotice ? expense.status !== 'approved' || expense.paymentMethod !== 'transfer' : expense.status !== 'pending') { await db.execute(`UPDATE ${table} SET state = 'skipped', updated_at = UTC_TIMESTAMP(3) WHERE expense_id = ?`, [expense.id]); continue; }
      const partner = PARTNERS.find(person => person.id === (paymentNotice ? 'ivan' : expense.approverId));
      const externalId = await (paymentNotice || partner.channel === 'email' ? sendEmail(expense, partner, paymentNotice) : sendWhatsApp(expense, partner));
      await db.execute(`UPDATE ${table} SET state = 'sent', external_id = ?, last_error = NULL, updated_at = UTC_TIMESTAMP(3) WHERE expense_id = ?`, [externalId, expense.id]);
    } catch (error) {
      // Unclassified failures can occur after delivery (e.g. DB outage).
      const uncertain = !(error instanceof DeliveryError) || error.uncertain;
      await db.execute(`UPDATE ${table} SET state = CASE WHEN ? THEN 'uncertain' WHEN ? AND attempts < 5 THEN 'queued' ELSE 'failed' END, last_error = ?, next_attempt_at = DATE_ADD(UTC_TIMESTAMP(3), INTERVAL 5 MINUTE), updated_at = UTC_TIMESTAMP(3) WHERE expense_id = ?`, [uncertain ? 1 : 0, error.retryable ? 1 : 0, error instanceof DeliveryError ? error.message : 'DELIVERY_UNCONFIRMED', row.expense_id]);
    }
  }
  return { processed: rows.length };
}
export async function handleExpenseWhatsAppMessage(message) {
  let payload = message?.button?.payload || message?.interactive?.button_reply?.id || '';
  let comment;
  // Only a quoted reply to our comment prompt can authorize a request.
  if (!payload && message?.context?.id && PARTNERS.some(person => person.channel === 'whatsapp' && person.destination === String(message.from))) {
    const [[prompt]] = await getDashboardDatabasePool().execute('SELECT expense_id, approval_token FROM admin_expense_whatsapp_comments WHERE message_id = ? AND sender = ? AND created_at >= DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 24 HOUR)', [message.context.id, String(message.from)]);
    if (prompt) {
      comment = message.text?.body?.trim();
      if (!comment || comment.length > APPROVAL_COMMENT_MAX_LENGTH) {
        await metaRequest('messages', { messaging_product: 'whatsapp', to: String(message.from), type: 'text', text: { body: `El comentario debe tener entre 1 y ${APPROVAL_COMMENT_MAX_LENGTH} caracteres. Respondé al mensaje que solicita el comentario. El gasto todavía no se aprobó.` } }, true);
        return true;
      }
      payload = `expense:${prompt.expense_id}:approve:${prompt.approval_token}`;
    }
  }
  if (!payload.startsWith('expense:')) return false;
  const [, id, action, token] = payload.split(':');
  if (!validExpenseId(id) || !['approve', 'reject', 'approve_comment'].includes(action) || !/^[a-f0-9]{48}$/.test(token || '')) return true;
  try {
    const record = await findExpense(id);
    const partner = PARTNERS.find(person => person.id === record.approverId && person.channel === 'whatsapp');
    if (!partner || (EXPENSE_TEST_RECIPIENTS?.whatsapp || partner.destination) !== String(message.from)) return true;
    const verify = expense => {
      const saved = Buffer.from(expense.approvalToken, 'hex'), received = Buffer.from(token, 'hex');
      if (saved.length !== received.length || !timingSafeEqual(saved, received)) throw new ExpenseError('Respuesta inválida.', 403);
    };
    if (action === 'approve_comment') {
      verify(record);
      if (record.status !== 'pending') return true;
      const result = await metaRequest('messages', { messaging_product: 'whatsapp', to: String(message.from), type: 'text', text: { body: `Solicitud de gasto ${record.number || record.id} · ${record.provider} · ${money(record.amountCents)}\nRespondé a ESTE mensaje usando “Responder” con tu comentario (hasta ${APPROVAL_COMMENT_MAX_LENGTH} caracteres). Al enviarlo, se aprobará el gasto con ese comentario. Si no querés aprobarlo, no respondas. Válido por 24 horas.` } }, true);
      if (!result.messages?.[0]?.id) throw new DeliveryError('MESSAGE_ID_MISSING', true);
      await getDashboardDatabasePool().execute('INSERT INTO admin_expense_whatsapp_comments (message_id, expense_id, sender, approval_token, created_at) VALUES (?, ?, ?, ?, UTC_TIMESTAMP(3))', [result.messages[0].id, id, String(message.from), token]);
      return true;
    }
    const actor = EXPENSE_TEST_RECIPIENTS ? { ...partner, name: 'Destinatario de prueba (WhatsApp)', email: EXPENSE_TEST_RECIPIENTS.email, auditId: 'test-whatsapp-recipient', role: 'partner' } : { ...partner, email: partner.id === 'daniela' ? process.env.EXPENSE_DANIELA_EMAIL || partner.email : partner.email, role: 'partner' };
    await changeExpense(id, action, actor, { channel: 'whatsapp', messageId: String(message.id || ''), ...(comment ? { comment } : {}), ...(EXPENSE_TEST_RECIPIENTS ? { testRecipient: EXPENSE_TEST_RECIPIENTS.whatsapp } : {}) }, verify);
  } catch (error) {
    // Repeated Meta deliveries / double taps are acknowledged without changing a decision.
    if (!(error instanceof ExpenseError) || ![403, 404, 409].includes(error.status)) throw error;
  }
  return true;
}
export async function retryExpenseNotification(id) {
  if (!notificationEnabled()) throw new ExpenseError('Los avisos automáticos están desactivados.', 503);
  const expense = await findExpense(id);
  if (expense.status !== 'pending') throw new ExpenseError('La solicitud ya fue resuelta.', 409);
  const [result] = await getDashboardDatabasePool().execute("UPDATE admin_expense_notifications SET state = 'queued', attempts = 0, next_attempt_at = UTC_TIMESTAMP(3), last_error = NULL, updated_at = UTC_TIMESTAMP(3) WHERE expense_id = ? AND state IN ('held', 'failed', 'uncertain')", [id]);
  if (!result.affectedRows) throw new ExpenseError('El aviso ya está en proceso o fue enviado.', 409);
}
