"use client";

import Image from 'next/image';
import {useEffect, useId, useRef, useState} from 'react';
import {motion, useReducedMotion} from 'framer-motion';
import {useLocale, useTranslations} from 'next-intl';
import {usePathname} from 'next/navigation';
import {AiFillInstagram} from 'react-icons/ai';
import {IoIosMail} from 'react-icons/io';
import {FaFacebookF, FaInstagram, FaYoutube} from 'react-icons/fa';
import {LinkComponent as LocalLink} from './LinkComponent';
import {Textura} from './Textura';
import {redesignedRooms} from '../sections/homeRedesign/content';
import {switchLocaleHref} from '@/app/lib/routes';
import {getVenueHours, venueDays, venues} from '@/app/lib/venueDetails';
import {useVenueHours} from './VenueHoursProvider';

function VenueHours({venue, locale}) {
  const hours = useVenueHours();
  return <ul className="siteFooter__hours">
    {getVenueHours(venue, locale, hours).map(hour => <li key={hour}>{hour}</li>)}
  </ul>;
}

function FooterHoursTable({locale}) {
  const hours = useVenueHours();
  return <div className="siteFooter__hoursTableWrap">
    <table className="siteFooter__hoursTable" aria-label={locale === 'es' ? 'Horarios por sede' : 'Opening hours by venue'}>
      <thead><tr><th scope="col">{locale === 'es' ? 'Día' : 'Day'}</th><th scope="col">Recoleta</th><th scope="col">Palermo</th></tr></thead>
      <tbody>{venueDays[locale].map((day, index) => <tr key={day}>
        <th scope="row">{day}</th><td>{hours.recoleta[index].join('–')}</td><td>{hours.palermo[index].join('–')}</td>
      </tr>)}</tbody>
    </table>
  </div>;
}

function HoursDisclosure({label, children, onExpand, onCollapseComplete}) {
  const [open, setOpen] = useState(false);
  const disclosureRef = useRef(null);
  const contentId = useId();
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    if (!open) return;
    const closeOutside = event => {
      if (!disclosureRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside, true);
    return () => document.removeEventListener('pointerdown', closeOutside, true);
  }, [open]);
  return <div className="siteFooter__disclosure" data-open={open} ref={disclosureRef}>
    <button type="button" className="siteFooter__hoursToggle" aria-expanded={open} aria-controls={contentId}
      onClick={event => {
        if (!open) onExpand?.(event);
        setOpen(value => !value);
      }}>{label}</button>
    <motion.div id={contentId} className="siteFooter__hoursContent" inert={!open} aria-hidden={!open}
      initial={false} animate={{height: open ? 'auto' : 0, opacity: open ? 1 : 0}}
      transition={{duration: reducedMotion ? 0 : .32, ease: [.22, 1, .36, 1]}}
      onAnimationComplete={() => { if (!open) onCollapseComplete?.(); }}>
      <div className="siteFooter__hoursContentInner">{children}</div>
    </motion.div>
  </div>;
}

const footerCopy = {
  es: {cta: '¿Ya armaste el grupo?', subtitle: 'Reservás online en menos de 1 minuto.', button: 'Ver turnos disponibles', locations: 'Dónde estamos', rooms: 'Juegos', plans: 'Planes', contact: 'Contacto', directions: 'Cómo llegar', hours: 'Ver horarios', privacy: 'Política de Privacidad', plansLinks: ['Cumpleaños', 'Empresas', 'Gift Card', 'Precios', 'Preguntas frecuentes']},
  en: {cta: 'Got your group together?', subtitle: 'Book online in less than 1 minute.', button: 'See available times', locations: 'Find us', rooms: 'Games', plans: 'Plans', contact: 'Contact', directions: 'Get directions', hours: 'Opening hours', privacy: 'Privacy Policy', plansLinks: ['Birthdays', 'Corporate events', 'Gift Card', 'Prices', 'FAQs']},
};

export const Footer = () => {
  const locale = useLocale();
  const pathname = usePathname();
  const copy = footerCopy[locale];
  const t = useTranslations('rooms');
  const [locationsHeight, setLocationsHeight] = useState(null);
  if (pathname.split('/').includes('admin')) return null;

  const nextLocale = locale === 'es' ? 'en' : 'es';
  const rooms = t.raw('list');
  const ratingLabel = rating => new Intl.NumberFormat(locale === 'es' ? 'es-AR' : 'en-US').format(rating);
  const destinations = ['/cumpleanios', '/empresas', '/gift-card', '/precios', '/faq'];
  return <footer id="siteFooter">
    <div className="siteFooter__mobile">
      <LocalLink className="button-g siteFooter__mobileBooking" href="/reservar">{copy.button}</LocalLink>
      {Object.entries(venues).map(([key, {name, address, rating, map, telephone, tel}]) => <section className={`siteFooter__mobileLocation siteFooter__mobileLocation--${key}`} key={key}>
        <div><h3>{name}</h3><p>{address} · ★ {ratingLabel(rating)}</p><a className="siteFooter__venuePhone" href={`tel:${tel}`}>{telephone}</a></div>
        <a className="siteFooter__directions" href={map} target="_blank" rel="noopener noreferrer">{copy.directions}</a>
        <HoursDisclosure label={copy.hours}><VenueHours venue={key} locale={locale} /><LocalLink href={`/${name.toLowerCase()}`}>{copy.button} →</LocalLink></HoursDisclosure>
      </section>)}
      <nav className="siteFooter__mobileLinks" aria-label={copy.plans}>
        <LocalLink href="/salas">{locale === 'es' ? 'Salas de escape' : 'Escape rooms'}</LocalLink>
        {copy.plansLinks.map((label, index) => <LocalLink href={destinations[index]} key={label}>{label}</LocalLink>)}
      </nav>
      <div className="siteFooter__mobileContact">
        <div className="siteFooter__mobileSocials">
          <a href="mailto:hola@gamehouseba.com" aria-label="Email"><IoIosMail /></a>
          <a href="https://www.instagram.com/gamehouseba/" target="_blank" rel="noopener noreferrer" aria-label="Instagram"><AiFillInstagram /></a>
          <a href="https://www.facebook.com/gamehouseba/" target="_blank" rel="noopener noreferrer" aria-label="Facebook"><FaFacebookF /></a>
          <a href="https://www.youtube.com/@gamehouseba" target="_blank" rel="noopener noreferrer" aria-label="YouTube"><FaYoutube /></a>
          <a href={switchLocaleHref(pathname, locale, nextLocale)} hrefLang={nextLocale} aria-label={locale === 'es' ? 'Switch to English' : 'Cambiar a español'}>{locale === 'es' ? 'En' : 'Es'}</a>
        </div>
        <p><a href="mailto:hola@gamehouseba.com">hola@gamehouseba.com</a> · <a href="tel:+5491164990581">+54 9 11 6499-0581</a></p>
      </div>
    </div>
    <div className="siteFooter__cta"><h2>{copy.cta}</h2><p>{copy.subtitle}</p><LocalLink className="button-g siteFooter__button" href="/reservar">{copy.button}</LocalLink></div>
    <div className="siteFooter__grid">
      <div className="siteFooter__locationsSlot" data-expanded={locationsHeight !== null} style={{minHeight: locationsHeight}}>
      <section className="siteFooter__locations"><h3>{copy.locations}</h3>
        {Object.values(venues).map(({name, address, rating, map, telephone, tel}) => <p key={name}>
          <strong>{name}</strong> · {address}, CABA · ★ {ratingLabel(rating)} {locale === 'es' ? 'en' : 'on'} Google ·{' '}
          <a href={map} target="_blank" rel="noopener noreferrer">{copy.directions}</a><br />
          <a href={`tel:${tel}`}>{telephone}</a>
        </p>)}
        <HoursDisclosure label={copy.hours}
          onExpand={event => setLocationsHeight(event.currentTarget.closest('.siteFooter__locationsSlot').getBoundingClientRect().height)}
          onCollapseComplete={() => setLocationsHeight(null)}>
          <FooterHoursTable locale={locale} />
          <LocalLink href="/reservar">{copy.button} →</LocalLink>
        </HoursDisclosure>
      </section>
      </div>
      <section className="siteFooter__rooms"><h3>{copy.rooms}</h3><div>{redesignedRooms.map(room => <LocalLink href={room.href} key={room.key}>{rooms.find(item => item.key === room.key)?.name || room.name}</LocalLink>)}</div></section>
      <section className="siteFooter__plans"><h3>{copy.plans}</h3>{copy.plansLinks.map((label, index) => <LocalLink href={destinations[index]} key={label}>{label}</LocalLink>)}</section>
      <section className="siteFooter__contact"><h3>{copy.contact}</h3><a href="mailto:hola@gamehouseba.com">hola@gamehouseba.com</a><a href="tel:+5491164990581">+54 9 11 6499-0581</a>
        <div className="siteFooter__socials">
          <a href="https://www.instagram.com/gamehouseba/" target="_blank" rel="noopener noreferrer" aria-label="Instagram"><FaInstagram /></a>
          <a href="https://www.facebook.com/gamehouseba/" target="_blank" rel="noopener noreferrer" aria-label="Facebook"><FaFacebookF /></a>
          <a href="https://www.youtube.com/@gamehouseba" target="_blank" rel="noopener noreferrer" aria-label="YouTube"><FaYoutube /></a>
        </div>
      </section>
    </div>
    <div className="siteFooter__bottom"><Textura select="espiral-rosa-verde" /><LocalLink href="/"><Image src="/logo-llave.png" alt="Game House" width={36} height={36} /></LocalLink><p>{new Date().getFullYear()} GAME HOUSE SA ©</p><LocalLink href="/politicas-de-privacidad">{copy.privacy}</LocalLink><LocalLink href="/gift-card">Gift-Card</LocalLink></div>
  </footer>;
};
