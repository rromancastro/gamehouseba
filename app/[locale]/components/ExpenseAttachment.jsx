"use client";

import { useEffect, useId, useState } from 'react';
import styles from './AdminExpenses.module.css';

export function AttachmentPreview({ user, expenseId, kind, attachment }) {
  const [url, setUrl] = useState(''), [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl;
    async function load() {
      try {
        const token = await user.getIdToken();
        const response = await fetch(`/api/admin/expenses/${expenseId}/attachment${kind === 'payment' ? '?kind=payment' : ''}`, {
          headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: controller.signal,
        });
        if (!response.ok) throw Error('No se pudo abrir el adjunto. Intentá nuevamente.');
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause.message);
      }
    }
    load();
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [user, expenseId, kind]);

  if (error) return <p className={styles.error} role="alert">{error}</p>;
  if (!url) return <p role="status">Cargando vista previa…</p>;
  return <div className={styles.attachmentPreview}>
    {attachment.mime === 'application/pdf' ? <>
      <iframe src={url} title={`Vista previa de ${attachment.name}`} />
      <p>Si el PDF no se muestra, <a href={url} target="_blank" rel="noopener noreferrer">abrilo en otra pestaña</a>.</p>
    </> : (
      // Blob URLs already contain the authenticated image and do not use the Next.js image optimizer.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt={`Vista previa de ${attachment.name}`} onError={() => setError('No se pudo mostrar la imagen. Podés intentar nuevamente o descargarla.')} />
    )}
  </div>;
}

export default function ExpenseAttachment({ user, expenseId, attachment, kind = 'request', disabled, onDownload }) {
  const [expanded, setExpanded] = useState(false);
  const previewId = useId();
  const label = kind === 'payment' ? 'comprobante de pago' : 'adjunto';
  return <div className={styles.attachment}>
    <p className={styles.attachmentName}>{attachment.name}</p>
    <div className={styles.attachmentActions}>
      <button type="button" disabled={disabled} aria-expanded={expanded} aria-controls={previewId} onClick={() => setExpanded(current => !current)}>{expanded ? 'Ocultar vista previa' : `Ver ${label}`}</button>
      <button type="button" disabled={disabled} onClick={onDownload}>Descargar {label}</button>
    </div>
    {expanded && <div id={previewId} role="region" aria-label={`Vista previa del ${label}`}>
      <AttachmentPreview user={user} expenseId={expenseId} kind={kind} attachment={attachment} />
    </div>}
  </div>;
}
