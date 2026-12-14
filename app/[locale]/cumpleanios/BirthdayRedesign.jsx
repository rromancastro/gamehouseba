"use client";

import {useRef, useState} from 'react';
import {useLocale} from 'next-intl';
import {FaWhatsapp} from 'react-icons/fa';
import {IoIosArrowDown, IoIosArrowUp} from 'react-icons/io';
import {Navbar} from '../components/Navbar';
import {CumpleaniosHeader} from '../sections/cumpleanios/CumpleaniosHeader';
import {CumpleaniosSixthSection} from '../sections/cumpleanios/CumpleaniosSixthSection';
import {CumpleaniosEighthSection} from '../sections/cumpleanios/CumpleaniosEighthSection';
import {BIRTHDAY_PACKS, birthdayWhatsApp, trackBirthdayWhatsApp} from '@/app/lib/birthdayModel.mjs';
import {birthdayCopy} from './birthdayCopy';
import {useIsMobile} from '../helpers/useIsMobile';
import BirthdayDateField from './BirthdayDateField';

export default function BirthdayRedesign({config, faq}) {
  const locale = useLocale();
  const copy = birthdayCopy[locale];
  const isMobile = useIsMobile(761);
  const [selected, setSelected] = useState('full');
  const [expanded, setExpanded] = useState('full');
  const [date, setDate] = useState('');
  const [dateError, setDateError] = useState(false);
  const dateButtonRef = useRef(null);
  const [children, setChildren] = useState('');
  const formatPrice = amount => typeof amount === 'number' ? `$${new Intl.NumberFormat('es-AR').format(amount)}` : copy.consult;
  function selectPack(pack) { setSelected(pack); setExpanded(pack); }
  function submit(event) {
    event.preventDefault();
    if (!date) {
      setDateError(true); dateButtonRef.current?.focus();
      if (dateButtonRef.current?.getAttribute('aria-expanded') !== 'true') dateButtonRef.current?.click();
      return;
    }
    trackBirthdayWhatsApp(selected, 'birthday_form');
    window.open(birthdayWhatsApp({pack: selected, date, children, locale}), '_blank', 'noopener,noreferrer');
  }
  return <>
    <Navbar />
    <main id="main-content" className="birthdayPage" tabIndex={-1}>
      <CumpleaniosHeader price={config.prices ? Math.min(...Object.values(config.prices)) : null} />
      <section className="birthdayPacks birthdayContainer" aria-labelledby="birthday-packs-title">
        <div className="birthdayPacks__heading"><h2 id="birthday-packs-title">{copy.packsTitle}</h2><p>{copy.journey}</p></div>
        <div className="birthdayPacks__grid">{BIRTHDAY_PACKS.map(pack => {
          const details = copy.packs[pack];
          return <article className={`birthdayPack birthdayPack--${pack}`} key={pack} data-selected={selected === pack} data-expanded={expanded === pack}>
            <button type="button" className="birthdayPack__toggle" aria-expanded={!isMobile || expanded === pack} aria-controls={`birthday-pack-${pack}`}
              onClick={() => { setSelected(pack); setExpanded(current => current === pack ? null : pack); }}>
              <span className="birthdayPack__intro">
                {config.featured === pack && <span className="birthdayPack__badge">★ {copy.popular}</span>}
                <span className="birthdayPack__name">{details.name}</span><span className="birthdayPack__tagline">{details.tagline}</span>
              </span>
              <span className="birthdayPack__price">{config.prices && <small className="birthdayPack__from">{copy.from}</small>}{formatPrice(config.prices?.[pack])} {config.prices && <small>{copy.perChild}</small>}</span>
              <span className="birthdayPack__chevron" aria-hidden="true">{expanded === pack ? <IoIosArrowUp /> : <IoIosArrowDown />}</span>
            </button>
            <div className="birthdayPack__body" id={`birthday-pack-${pack}`} inert={isMobile && expanded !== pack}><div className="birthdayPack__bodyInner">
              <ul>{details.features.map((feature, index) => <li key={feature} data-excluded={pack === 'play' && index > 0}><span aria-hidden="true">{pack === 'play' && index > 0 ? '×' : '✓'}</span>{feature}</li>)}</ul>
              <a href="#consulta-cumple" className="birthdayPack__cta" onClick={() => selectPack(pack)}>{copy.consult}</a>
            </div></div>
          </article>;
        })}</div>
      </section>
      <CumpleaniosSixthSection title={copy.gallery} />
      <CumpleaniosEighthSection title={copy.reviews} items={config.reviews} googleSummary={config.googleSummary} />
      <div className="birthdayBottom birthdayContainer">
        <div className="birthdayQuestions">{faq}</div>
        <section className="birthdayConsult" id="consulta-cumple" aria-labelledby="birthday-consult-title">
          <h2 id="birthday-consult-title">{copy.formTitle}</h2>
          <form onSubmit={submit}>
            <div className="birthdayConsult__fields">
              <BirthdayDateField label={copy.date} value={date} buttonRef={dateButtonRef} error={dateError} onChange={next => { setDate(next); setDateError(false); }} />
              <label>{copy.children}<input type="number" required min={selected === 'play' ? 1 : 10} max="32" step="1" inputMode="numeric" value={children} onChange={event => setChildren(event.target.value)} /></label>
              <label>{copy.type}<select value={selected} onChange={event => selectPack(event.target.value)}>{BIRTHDAY_PACKS.map(pack => <option value={pack} key={pack}>{copy.packs[pack].name}</option>)}</select></label>
            </div>
            <button type="submit"><FaWhatsapp aria-hidden="true" /><span>{locale === 'es' ? 'Consultar por WhatApp' : 'Ask on WhatsApp'}</span></button>
            <p>{copy.formNote}</p>
          </form>
        </section>
      </div>
    </main>
  </>;
}
