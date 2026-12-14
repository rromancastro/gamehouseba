"use client";

import {useEffect, useRef, useState} from 'react';
import {useLocale} from 'next-intl';
import {TbCalendar} from 'react-icons/tb';
import {CalendarComponent} from '../components/CalendarComponent';
import {bookingDateKey} from '@/app/lib/bookingDateSelector.mjs';

export default function BirthdayDateField({label, value, onChange, buttonRef, error}) {
  const locale = useLocale();
  const rootRef = useRef(null);
  const [open, setOpen] = useState(false);
  const date = value ? new Date(value + 'T12:00:00') : null;
  useEffect(() => {
    if (!open) return;
    const outside = event => { if (!rootRef.current?.contains(event.target)) setOpen(false); };
    const escape = event => {
      if (event.key !== 'Escape') return;
      setOpen(false); buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open, buttonRef]);
  return <div className="birthdayDateField" ref={rootRef}>
    <label htmlFor="birthday-date-button">{label}</label>
    <button id="birthday-date-button" type="button" ref={buttonRef} className="birthdayDateField__button"
      aria-expanded={open} aria-controls="birthday-date-calendar" aria-haspopup="dialog"
      aria-describedby={error ? 'birthday-date-error' : undefined} onClick={() => setOpen(current => !current)}>
      <span>{date ? new Intl.DateTimeFormat(locale === 'es' ? 'es-AR' : 'en-GB', {day: '2-digit', month: '2-digit', year: 'numeric'}).format(date)
        : locale === 'es' ? 'Elegí la fecha' : 'Choose a date'}</span><TbCalendar aria-hidden="true" />
    </button>
    {error && <p id="birthday-date-error" className="birthdayDateField__error" role="alert">{locale === 'es' ? 'Elegí una fecha para consultar.' : 'Choose a date to continue.'}</p>}
    {open && <div className="birthdayDateField__calendar" id="birthday-date-calendar" role="dialog" aria-label={label}>
      <CalendarComponent fechaDeEntrega={date} setShowCalendar={setOpen} setFechaDeEntrega={next => {
        onChange(bookingDateKey(next)); buttonRef.current?.focus();
      }} />
    </div>}
  </div>;
}
