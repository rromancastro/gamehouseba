"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { PARTNERS, PEOPLE } from '@/app/lib/adminPermissions.mjs';
import { APPROVAL_COMMENT_MAX_LENGTH, EXPENSE_STATUSES, PAYMENT_METHODS, businessDate, canRecordExpensePayment } from '@/app/lib/expenses/model.mjs';
import ExpenseAttachment, { AttachmentPreview } from './ExpenseAttachment';
import styles from './AdminExpenses.module.css';

const money = cents => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(cents / 100);
const person = id => PEOPLE.find(item => item.id === id)?.name || '—';
const stamp = value => value ? new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', dateStyle: 'short', timeStyle: 'short' }).format(new Date(value)) : '—';
const dateLabel = value => value ? value.split('-').reverse().join('/') : '—';
const notificationLabels = { held: 'Pausado al crear la solicitud', queued: 'En cola', sending: 'Enviando', sent: 'Enviado', failed: 'No se pudo enviar', uncertain: 'Envío sin confirmar', skipped: 'Solicitud ya resuelta' };
const blank = () => ({ provider: '', concept: '', amount: '', approverId: '', paymentMethod: '', otherPayment: '', payerId: '', bank: { holder: '', taxId: '', account: '', alias: '' } });
const emptyFilters = { from: '', to: '', employee: '', status: '', provider: '', page: 1 };

function ExpenseStatus({ status }) {
  return <span className={`${styles.badge} ${styles[status]}`}>
    {status === 'approved' ? <><span className={styles.approvalCheck} aria-hidden="true">✓</span>Aprobado<strong className={styles.paymentDue}>/ Pendiente de pago</strong></> : EXPENSE_STATUSES[status]}
  </span>;
}

function ExpenseDecisionActions({ busy, onAction }) {
  const [comment, setComment] = useState('');
  return <form className={styles.approval} onSubmit={event => { event.preventDefault(); onAction('approve', comment); }}>
    <label>Comentario al aprobar (opcional)
      <textarea name="approvalComment" rows={3} maxLength={APPROVAL_COMMENT_MAX_LENGTH} value={comment} disabled={busy} onChange={event => setComment(event.target.value)} />
      <small>Hasta {APPROVAL_COMMENT_MAX_LENGTH} caracteres. Quedará visible en el detalle de la solicitud.</small>
    </label>
    <div className={styles.actions}><button type="submit" className={styles.primary} disabled={busy}>Aprobar gasto</button><button type="button" className={styles.danger} disabled={busy} onClick={() => onAction('reject')}>Rechazar gasto</button></div>
  </form>;
}

function ExpenseFileInput({ label, file, onChange, disabled, required = false }) {
  const inputRef = useRef(null), cameraRef = useRef(null);
  return <div className={styles.full}>
    <label>{label}<input ref={inputRef} type="file" disabled={disabled} required={required && !file} onChange={event => onChange(event.target.files?.[0] || null)} /></label>
    <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden disabled={disabled} aria-label={`Sacar foto: ${label}`} onChange={event => {
      const photo = event.target.files?.[0];
      if (photo) { if (inputRef.current) inputRef.current.value = ''; onChange(photo); }
    }} />
    <div className={styles.attachmentActions}><button type="button" disabled={disabled} onClick={() => { cameraRef.current.value = ''; cameraRef.current.click(); }}>Sacar foto</button></div>
    {file && <small className={styles.reference}>Archivo seleccionado: {file.name}</small>}
    <small>Cualquier formato, incluidas fotos HEIC/HEIF de la cámara y PDF. Hasta 10 MB.</small>
  </div>;
}

export default function AdminExpenses({ user }) {
  const [data, setData] = useState(null), [filters, setFilters] = useState(emptyFilters);
  const [draftFilters, setDraftFilters] = useState(emptyFilters);
  const [form, setForm] = useState(blank), [section, setSection] = useState('reports');
  const [selected, setSelected] = useState(null), [selectedId, setSelectedId] = useState('');
  const [tablePreview, setTablePreview] = useState(null);
  const [busy, setBusy] = useState(false), [loading, setLoading] = useState(true);
  const [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [paidBy, setPaidBy] = useState(''), [paidDate, setPaidDate] = useState(businessDate);
  const [attachmentFile, setAttachmentFile] = useState(null), [receiptFile, setReceiptFile] = useState(null);
  const requestKey = useRef(null), detailRef = useRef(null);

  const request = useCallback(async (url, options = {}) => {
    const token = await user.getIdToken();
    const response = await fetch(url, { ...options, headers: { ...options.headers, Authorization: `Bearer ${token}` }, cache: 'no-store' });
    const result = await response.json().catch(() => null);
    if (!response.ok) { const error = Error(result?.error || (response.status === 413 ? 'El servidor rechazó el archivo por su tamaño. Probá con uno más liviano.' : 'No se pudo completar la operación.')); error.status = response.status; throw error; }
    if (!result) throw Error('El servidor devolvió una respuesta inesperada. Intentá nuevamente.');
    return result;
  }, [user]);
  const load = useCallback(async (signal, { includeSelected = true } = {}) => {
    const result = await request('/api/admin/expenses?' + new URLSearchParams(filters), { signal });
    setData(result);
    if (selectedId && includeSelected) {
      try {
        const detail = await request('/api/admin/expenses/' + selectedId, { signal });
        setSelected(detail.expense);
      } catch (cause) {
        if (cause.status !== 404) throw cause;
        setSelected(null); setSelectedId('');
      }
    }
  }, [request, filters, selectedId]);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('expense');
    if (id) setSelectedId(id);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    load(controller.signal).catch(cause => { if (cause.name !== 'AbortError') setError(cause.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    const refresh = () => { if (!document.hidden) load(controller.signal).catch(() => {}); };
    const timer = setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => { controller.abort(); clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [load]);
  const paymentFormExpenseId = useRef('');
  useEffect(() => {
    if (selected && paymentFormExpenseId.current !== selected.id) {
      paymentFormExpenseId.current = selected.id;
      setReceiptFile(null);
      setPaidBy(data?.identity?.role === 'employee' ? data.identity.id : selected.payerId); setPaidDate(businessDate());
    }
  }, [selected, data?.identity]);

  const field = event => setForm(current => ({ ...current, [event.target.name]: event.target.value }));
  const bankField = event => setForm(current => ({ ...current, bank: { ...current.bank, [event.target.name]: event.target.value } }));
  const applyFilters = event => { event.preventDefault(); setFilters({ ...draftFilters, page: 1 }); };
  async function submit(event) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      requestKey.current ||= crypto.randomUUID();
      const body = new FormData(); body.set('data', JSON.stringify({ ...form, requestKey: requestKey.current }));
      const file = attachmentFile;
      if (file?.size > 10 * 1024 * 1024) throw Error('El adjunto no puede superar los 10 MB.');
      if (file) body.set('attachment', file);
      const result = await request('/api/admin/expenses', { method: 'POST', body });
      setSelected(result.expense); setSelectedId(result.expense.id);
      setSection('reports'); setForm(blank()); setAttachmentFile(null); requestKey.current = null;
      setNotice(result.notificationsEnabled ? `Solicitud ${result.expense.number} registrada. El aviso al socio queda en la cola de envío.` : `Solicitud ${result.expense.number} registrada con el aviso pausado. No se enviará automáticamente al habilitar los avisos.`);
      await load(undefined, { includeSelected: false });
    } catch (cause) { setError(cause.message); }
    finally { setBusy(false); }
  }
  async function action(actionName, comment = '') {
    if (busy || !selected) return;
    if (actionName === 'retry-notification' && !window.confirm('Si el aviso anterior llegó, este reenvío puede duplicarlo. ¿Querés reenviarlo?')) return;
    if (actionName !== 'retry-notification' && !window.confirm(actionName === 'delete' ? `¿Querés eliminar la solicitud de ${selected.provider} por ${money(selected.amountCents)}? Dejará de aparecer en la planilla.` : actionName === 'pay' ? `¿Confirmás que ${person(paidBy)} realizó el pago de ${money(selected.amountCents)}?` : `¿Querés ${actionName === 'approve' ? 'aprobar' : 'rechazar'} esta solicitud de ${money(selected.amountCents)}?`)) return;
    setBusy(true); setError(''); setNotice('');
    try {
      if (actionName === 'delete') {
        await request('/api/admin/expenses/' + selected.id, { method: 'DELETE' });
        setSelected(null); setSelectedId(''); setNotice('Solicitud eliminada.');
        const url = new URL(window.location.href); url.searchParams.delete('expense'); window.history.replaceState(null, '', url.pathname + url.search);
        await load(undefined, { includeSelected: false });
        return;
      }
      const input = { action: actionName, paidBy, paidDate, ...(actionName === 'approve' ? { comment } : {}) };
      let options = { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) };
      if (actionName === 'pay' && data.identity.role === 'employee' && selected.paymentMethod === 'cash') {
        const file = receiptFile;
        if (!file) throw Error('Adjuntá el ticket o comprobante para confirmar el pago.');
        if (file.size > 10 * 1024 * 1024) throw Error('El comprobante no puede superar los 10 MB.');
        const body = new FormData(); body.set('data', JSON.stringify(input)); body.set('receipt', file);
        options = { method: 'PATCH', body };
      }
      const result = await request('/api/admin/expenses/' + selected.id, options);
      setSelected(result.expense); setNotice(actionName === 'retry-notification' ? 'Aviso agregado a la cola de envío.' : 'Operación registrada.');
      await load();
    } catch (cause) { setError(cause.message); await load().catch(() => {}); }
    finally { setBusy(false); }
  }
  async function attachment(kind = 'request') {
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/admin/expenses/${selected.id}/attachment${kind === 'payment' ? '?kind=payment' : ''}`, { headers: { Authorization: `Bearer ${await user.getIdToken()}` }, cache: 'no-store' });
      if (!response.ok) throw Error('No se pudo descargar el adjunto.');
      const url = URL.createObjectURL(await response.blob()), link = document.createElement('a');
      link.href = url; link.download = (kind === 'payment' ? selected.payment.receipt : selected.attachment).name; document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (cause) { setError(cause.message); }
    finally { setBusy(false); }
  }
  function openExpense(expense) {
    setSelected(expense); setSelectedId(expense.id); setError(''); setNotice('');
    window.history.replaceState(null, '', '?expense=' + expense.id);
    setTimeout(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }
  function toggleTablePreview(expenseId, kind) {
    setTablePreview(current => current?.expenseId === expenseId && current.kind === kind ? null : { expenseId, kind });
  }
  const partner = data?.identity?.role === 'partner';
  return <main className={styles.main}>
    <header className={styles.header}>
      <div><p className={styles.eyebrow}>ADMINISTRACIÓN</p><h1>Solicitud de gasto</h1><p>Solicitudes, autorizaciones y pagos en un solo lugar.</p></div>
    </header>
    <div className={styles.sections} role="group" aria-label="Secciones de gastos">
      <button aria-pressed={section === 'reports'} className={section === 'reports' ? styles.primary : ''} disabled={busy} onClick={() => setSection('reports')}>Reportes</button>
      <button aria-pressed={section === 'create'} className={section === 'create' ? styles.primary : ''} disabled={busy || !data?.identity} onClick={() => setSection('create')}>Cargar</button>
    </div>
    {error && <p className={styles.error} role="alert">{error}</p>}
    {notice && <p className={styles.notice} role="status">{notice}</p>}
    {data && !data.notificationsEnabled && <p className={styles.warning}>Los avisos automáticos todavía no están habilitados. Las solicitudes se guardan y los socios pueden resolverlas desde este panel.</p>}
    {data && section === 'reports' && <div className={styles.summary}>
      <div><span>Aprobados pendientes de pago</span><strong>{money(data.pendingPayment.amountCents)}</strong><span>{data.pendingPayment.count} solicitudes</span></div>
      <button onClick={() => { const next = { ...emptyFilters, status: 'approved' }; setFilters(next); setDraftFilters(next); }}>Ver pendientes de pago</button>
    </div>}
    {section === 'create' && data?.identity && <section className={styles.card}>
      <h2>Nueva solicitud</h2><p>Fecha: {dateLabel(businessDate())} · Solicitante: {data?.identity?.name}. Una vez enviada, la solicitud no se puede modificar.</p>
      <form onSubmit={submit} className={styles.form}>
        <fieldset disabled={busy} className={styles.fields}>
          <label>Proveedor<input name="provider" required maxLength={160} value={form.provider} onChange={field} autoComplete="organization" /></label>
          <label>Importe (ARS)<input name="amount" required type="number" min="0.01" max="9999999999.99" step="0.01" inputMode="decimal" value={form.amount} onChange={field} /></label>
          <label className={styles.full}>Concepto<textarea name="concept" required maxLength={1000} rows={3} value={form.concept} onChange={field} /></label>
          <label>Quién debe autorizar<select name="approverId" required value={form.approverId} onChange={field}><option value="">Seleccionar socio</option>{PARTNERS.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>Forma de pago<select name="paymentMethod" required value={form.paymentMethod} onChange={field}><option value="">Seleccionar medio</option>{Object.entries(PAYMENT_METHODS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
          {form.paymentMethod === 'other' && <label>Especificá el medio<input name="otherPayment" required maxLength={120} value={form.otherPayment} onChange={field} /></label>}
          <label>Quién realiza el pago<select name="payerId" required value={form.payerId} onChange={field}><option value="">Seleccionar persona</option>{PEOPLE.map(item => <option key={item.id} value={item.id}>{item.name}{form.paymentMethod ? ' · ' + PAYMENT_METHODS[form.paymentMethod] : ''}</option>)}</select></label>
          {form.paymentMethod === 'transfer' && <fieldset className={styles.bank}><legend>Datos de la cuenta</legend>
            <label>Nombre del titular<input name="holder" required maxLength={160} value={form.bank.holder} onChange={bankField} /></label>
            <label>CUIT/CUIL<input name="taxId" required maxLength={20} inputMode="numeric" value={form.bank.taxId} onChange={bankField} /></label>
            <label>CBU/CVU<input name="account" maxLength={22} inputMode="numeric" value={form.bank.account} onChange={bankField} required={!form.bank.alias} /></label>
            <label>Alias<input name="alias" maxLength={20} value={form.bank.alias} onChange={bankField} required={!form.bank.account} /></label>
            <p className={styles.full}>Completá CBU/CVU o alias; también podés indicar ambos.</p>
          </fieldset>}
          <ExpenseFileInput label="Adjunto (opcional)" file={attachmentFile} onChange={setAttachmentFile} disabled={busy} />
        </fieldset>
        <button className={styles.primary} disabled={busy}>{busy ? 'Guardando…' : 'Enviar solicitud'}</button>
      </form>
    </section>}
    {section === 'reports' && <section className={styles.card} aria-label="Planilla de solicitudes">
      <h2>{partner ? 'Todas las solicitudes' : 'Mis solicitudes'}</h2>
      <form className={styles.filters} onSubmit={applyFilters}>
        <label>Desde<input type="date" value={draftFilters.from} onChange={event => setDraftFilters({ ...draftFilters, from: event.target.value })} /></label>
        <label>Hasta<input type="date" value={draftFilters.to} onChange={event => setDraftFilters({ ...draftFilters, to: event.target.value })} /></label>
        {partner && <label>Solicitante<select value={draftFilters.employee} onChange={event => setDraftFilters({ ...draftFilters, employee: event.target.value })}><option value="">Todos</option>{PEOPLE.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
        <label>Estado<select value={draftFilters.status} onChange={event => setDraftFilters({ ...draftFilters, status: event.target.value })}><option value="">Todos</option>{Object.entries(EXPENSE_STATUSES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label>Proveedor<input maxLength={160} value={draftFilters.provider} onChange={event => setDraftFilters({ ...draftFilters, provider: event.target.value })} placeholder="Buscar proveedor" /></label>
        <button type="submit" disabled={loading}>Filtrar</button><button type="button" onClick={() => { setFilters(emptyFilters); setDraftFilters(emptyFilters); }}>Limpiar</button>
      </form>
      {loading && <p role="status">Cargando solicitudes…</p>}
      {!loading && data?.items.length === 0 && <p>No hay solicitudes con estos filtros.</p>}
      <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Solicitudes de gasto. Podés desplazar la tabla horizontalmente."><table>
        <thead><tr>{['N.º', 'Fecha / Solicitante', 'Proveedor / Concepto', 'Importe', 'Estado', 'Autoriza / Decisión', 'Forma de pago', 'Responsable / Pago', 'Acciones'].map((name, index) => <th key={index} scope="col">{name}</th>)}</tr></thead>
        <tbody>{data?.items.map(expense => <Fragment key={expense.id}><tr data-status={expense.status} className={expense.id === selectedId ? styles.selected : ''}>
          <td className={styles.amount}>{expense.number || '—'}</td>
          <td>{dateLabel(expense.date)}<small>{expense.requesterName}</small></td><td>{expense.provider}<small className={styles.concept}>{expense.concept}</small></td>
          <td className={styles.amount}>{money(expense.amountCents)}</td><td><ExpenseStatus status={expense.status} /></td>
          <td>{person(expense.approverId)}<small>{expense.decision ? `${expense.decision.name} · ${stamp(expense.decision.at)}` : 'Sin decisión'}</small></td>
          <td>{PAYMENT_METHODS[expense.paymentMethod]}{expense.otherPayment && <small>{expense.otherPayment}</small>}</td>
          <td>{person(expense.payment?.paidBy || expense.payerId)}<small>{expense.payment ? dateLabel(expense.payment.date) : 'Sin pagar'}</small></td>
          <td><div className={styles.tableActions}>
            {expense.attachment && <button type="button" disabled={busy} aria-expanded={tablePreview?.expenseId === expense.id && tablePreview.kind === 'request'} aria-controls={`expense-preview-${expense.id}`} onClick={() => toggleTablePreview(expense.id, 'request')}>{tablePreview?.expenseId === expense.id && tablePreview.kind === 'request' ? 'Ocultar adjunto' : 'Ver adjunto'}</button>}
            {expense.payment?.receipt && <button type="button" disabled={busy} aria-expanded={tablePreview?.expenseId === expense.id && tablePreview.kind === 'payment'} aria-controls={`expense-preview-${expense.id}`} onClick={() => toggleTablePreview(expense.id, 'payment')}>{tablePreview?.expenseId === expense.id && tablePreview.kind === 'payment' ? 'Ocultar comprobante' : 'Ver comprobante'}</button>}
            <button type="button" onClick={() => openExpense(expense)}>Ver detalle</button>
          </div></td>
        </tr>
        {tablePreview?.expenseId === expense.id && (tablePreview.kind === 'payment' ? expense.payment?.receipt : expense.attachment) && <tr><td colSpan={9}>
          <section id={`expense-preview-${expense.id}`} className={styles.tableAttachmentPreview} aria-label={`Adjunto de la solicitud ${expense.number || ''}`}>
            <div className={styles.header}><div><h3>{tablePreview.kind === 'payment' ? 'Comprobante de pago' : 'Adjunto'} · Solicitud {expense.number || '—'}</h3><p className={styles.attachmentName}>{(tablePreview.kind === 'payment' ? expense.payment.receipt : expense.attachment).name}</p></div><button type="button" onClick={() => setTablePreview(null)}>Cerrar vista previa</button></div>
            <AttachmentPreview key={`${expense.id}:${tablePreview.kind}`} user={user} expenseId={expense.id} kind={tablePreview.kind} attachment={tablePreview.kind === 'payment' ? expense.payment.receipt : expense.attachment} />
          </section>
        </td></tr>}
        </Fragment>)}</tbody>
      </table></div>
      <div className={styles.pagination}><button disabled={loading || filters.page <= 1} onClick={() => setFilters(current => ({ ...current, page: current.page - 1 }))}>Anterior</button><span>Página {filters.page}</span><button disabled={loading || !data?.hasMore} onClick={() => setFilters(current => ({ ...current, page: current.page + 1 }))}>Siguiente</button></div>
    </section>}
    {section === 'reports' && selected && <section className={styles.card} data-status={selected.status} ref={detailRef} aria-label="Detalle de la solicitud">
      <div className={styles.header}><h2>Solicitud {selected.number || '—'}</h2><ExpenseStatus status={selected.status} /></div>
      <dl className={styles.details}>
        {[
          ['Fecha', dateLabel(selected.date)], ['Solicitante', selected.requesterName], ['Proveedor', selected.provider], ['Importe (ARS)', money(selected.amountCents)],
          ['Concepto', selected.concept], ['Autoriza', person(selected.approverId)], ['Forma de pago', selected.otherPayment || PAYMENT_METHODS[selected.paymentMethod]], ['Responsable previsto', person(selected.payerId)],
          ...(selected.bank ? [['Titular', selected.bank.holder], ['CUIT/CUIL', selected.bank.taxId], ['CBU/CVU', selected.bank.account || 'No informado'], ['Alias', selected.bank.alias || 'No informado']] : []),
          ['Decisión registrada por', selected.decision?.name || 'Pendiente'], ['Fecha de decisión', stamp(selected.decision?.at)],
          ...(selected.decision?.comment ? [['Comentario de aprobación', selected.decision.comment]] : []),
          ...(selected.payment ? [['Pagado por', person(selected.payment.paidBy)], ['Fecha de pago', dateLabel(selected.payment.date)], ['Pago registrado por', selected.payment.recordedByName], ['Registro del pago', stamp(selected.payment.at)]] : []),
        ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      {selected.attachment && <ExpenseAttachment key={`${selected.id}:request`} user={user} expenseId={selected.id} attachment={selected.attachment} disabled={busy} onDownload={() => attachment()} />}
      {selected.payment?.receipt && <ExpenseAttachment key={`${selected.id}:payment`} user={user} expenseId={selected.id} attachment={selected.payment.receipt} kind="payment" disabled={busy} onDownload={() => attachment('payment')} />}
      <p>Aviso al socio: {notificationLabels[selected.notification?.state] || 'En cola'}.</p>
      {selected.notification?.state === 'uncertain' && <p className={styles.warning}>El envío no pudo confirmarse. Revisá si el socio recibió el aviso antes de reenviarlo.</p>}
      {partner && data.notificationsEnabled && selected.status === 'pending' && ['held', 'failed', 'uncertain'].includes(selected.notification?.state) && <button disabled={busy} onClick={() => action('retry-notification')}>{selected.notification?.state === 'held' ? 'Enviar aviso al socio' : 'Reintentar aviso al socio'}</button>}
      {partner && selected.status === 'pending' && selected.approverId === data.identity.id && <ExpenseDecisionActions key={selected.id} busy={busy} onAction={action} />}
      {canRecordExpensePayment(selected, data?.identity) && <form key={selected.id} className={styles.payment} onSubmit={event => { event.preventDefault(); action('pay'); }}>
        <h3>Registrar pago</h3><p>Confirmá el pago realizado. Esta acción no ejecuta una transferencia.</p>
        <label>Quién realizó el pago<select value={paidBy} onChange={event => setPaidBy(event.target.value)} required disabled={!partner}>{(partner ? PEOPLE : [data.identity]).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>Fecha del pago<input type="date" value={paidDate} min={selected.decision ? businessDate(new Date(selected.decision.at)) : selected.date} max={businessDate()} required onChange={event => setPaidDate(event.target.value)} /></label>
        {!partner && selected.paymentMethod === 'cash' && <ExpenseFileInput label="Ticket o comprobante (obligatorio)" file={receiptFile} onChange={setReceiptFile} required disabled={busy} />}
        <button className={styles.primary} disabled={busy}>Marcar como pagado</button>
      </form>}
      {partner && <div className={styles.actions}><button className={styles.danger} disabled={busy} onClick={() => action('delete')}>Eliminar solicitud</button></div>}
    </section>}
  </main>;
}
