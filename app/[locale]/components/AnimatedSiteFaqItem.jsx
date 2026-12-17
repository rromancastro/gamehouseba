"use client";

import {useId} from 'react';
import {useFaqItemState} from './FaqAccordionProvider';
import styles from './siteFaq.module.scss';

export default function AnimatedSiteFaqItem({question, children}) {
  const answerId = useId();
  const [open, setOpen] = useFaqItemState(answerId);
  const triggerId = useId();
  return <article className={styles.item}
    onPointerEnter={event => { if (event.pointerType === 'mouse') setOpen(true); }}>
    <h3><button type="button" className={styles.trigger} id={triggerId} aria-expanded={open} aria-controls={answerId}
      onClick={() => setOpen(current => !current)} onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}>{question}</button></h3>
    <div id={answerId} role="region" aria-labelledby={triggerId} aria-hidden={!open} inert={!open}
      className={`${styles.collapsible}${open ? ` ${styles.collapsibleOpen}` : ''}`}>
      <div className={styles.answerClip}><div className={styles.answer}>{children}</div></div>
    </div>
  </article>;
}
