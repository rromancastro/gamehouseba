"use client";

import {useId, useState} from 'react';
import styles from './siteFaq.module.scss';

export default function AnimatedSiteFaqItem({question, children}) {
  const [open, setOpen] = useState(false);
  const answerId = useId();
  const triggerId = useId();
  return <article className={styles.item}
    onPointerEnter={event => { if (event.pointerType === 'mouse') setOpen(true); }}
    onPointerLeave={event => { if (event.pointerType === 'mouse' && !event.currentTarget.contains(document.activeElement)) setOpen(false); }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <h3><button type="button" className={styles.trigger} id={triggerId} aria-expanded={open} aria-controls={answerId}
      onClick={() => setOpen(current => !current)} onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}>{question}</button></h3>
    <div id={answerId} role="region" aria-labelledby={triggerId} aria-hidden={!open} inert={!open}
      className={`${styles.collapsible}${open ? ` ${styles.collapsibleOpen}` : ''}`}>
      <div className={styles.answerClip}><div className={styles.answer}>{children}</div></div>
    </div>
  </article>;
}
