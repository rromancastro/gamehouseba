"use client";

import { useEffect, useId, useState } from 'react';
import styles from './AdminExpenses.module.css';

export function AttachmentPreview({ user, expenseId, kind, attachment }) {
  const [file, setFile] = useState(null), [error, setError] = useState('');
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const objectUrls = [];
    async function load() {
      try {
        const token = await user.getIdToken();
        const response = await fetch(`/api/admin/expenses/${expenseId}/attachment${kind === 'payment' ? '?kind=payment' : ''}`, {
          headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: controller.signal,
        });
        if (!response.ok) throw Error('No se pudo abrir el adjunto. Intentá nuevamente.');
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        const originalUrl = URL.createObjectURL(blob);
        objectUrls.push(originalUrl);
        let preview = { url: originalUrl, originalUrl, mime: attachment.mime };
        if (['image/heic', 'image/heif'].includes(attachment.mime)) {
          try {
            const { heicTo } = await import('heic-to/csp');
            if (controller.signal.aborted) return;
            const converted = await heicTo({ blob, type: 'image/jpeg', quality: 0.85 });
            if (controller.signal.aborted) return;
            const url = URL.createObjectURL(converted);
            objectUrls.push(url);
            preview = { url, originalUrl, mime: 'image/jpeg' };
          } catch {
            // Keep the original downloadable if this device cannot decode the photo.
          }
        }
        if (!controller.signal.aborted) setFile(preview);
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause.message);
      }
    }
    load();
    return () => { controller.abort(); objectUrls.forEach(url => URL.revokeObjectURL(url)); };
  }, [user, expenseId, kind, attachment.mime]);

  if (error) return <p className={styles.error} role="alert">{error}</p>;
  if (!file) return <p role="status">Preparando vista previa…</p>;
  const image = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/avif'].includes(file.mime);
  return <div className={styles.attachmentPreview}>
    {file.mime === 'application/pdf' ? <>
      <iframe src={file.url} title={`Vista previa de ${attachment.name}`} />
      <p>Si el PDF no se muestra, <a href={file.url} target="_blank" rel="noopener noreferrer">abrilo en otra pestaña</a>.</p>
    </> : image && !imageFailed ? (
      // Blob URLs already contain the authenticated image and do not use the Next.js image optimizer.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={file.url} alt={`Vista previa de ${attachment.name}`} onError={() => setImageFailed(true)} />
    ) : <p>La vista previa no está disponible para este archivo. <a href={file.originalUrl} download={attachment.name}>Descargar {attachment.name}</a></p>}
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
