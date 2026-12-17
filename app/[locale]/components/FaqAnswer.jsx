"use client";

import Link from 'next/link';
import {localizeHref} from '@/app/lib/routes';
import {getHoursFaqAnswer, getHoursFaqParts, venueDays} from '@/app/lib/venueDetails';
import {useVenueHours} from './VenueHoursProvider';
import styles from './siteFaq.module.scss';

const links = {
  es: {
    price: [['Precios', '/precios']],
    booking: [['Reservar', '/reservar']],
    cancellation: [['WhatsApp', 'https://wa.me/5491164990581']],
    reschedule: [['WhatsApp', 'https://wa.me/5491164990581']],
    'gift-card': [['Gift Card', '/gift-card']],
    transport: [['Cómo llego', 'https://mapa.buenosaires.gob.ar/']],
    birthday: [['packs de cumpleaños', '/cumpleanios']],
    corporate: [['Cotizá tu evento', '/empresas']],
  },
  en: {
    price: [['Prices', '/precios']],
    booking: [['Book,', '/reservar']],
    cancellation: [['WhatsApp', 'https://wa.me/5491164990581']],
    reschedule: [['WhatsApp', 'https://wa.me/5491164990581']],
    'gift-card': [['Gift Card', '/gift-card']],
    transport: [['Cómo llego', 'https://mapa.buenosaires.gob.ar/']],
    birthday: [['birthday packages', '/cumpleanios']],
    corporate: [['Get a quote for your event', '/empresas']],
  },
};

export function FaqAnswer({item, locale, showHoursTable = false}) {
  const hours = useVenueHours();
  const english = locale === 'en';
  if (item.id === 'hours' && showHoursTable) {
    const {intro, footer} = getHoursFaqParts(item.answer, locale);
    const bookLabel = english ? 'Book' : 'Reservar';
    const [before, after] = footer.split(bookLabel);
    return <>
      <p>{intro}</p>
      <table className={styles.hours}>
        <thead><tr><th scope="col">{english ? 'Day' : 'Día'}</th><th scope="col">Recoleta</th><th scope="col">Palermo</th></tr></thead>
        <tbody>{venueDays[locale].map((day, index) => <tr key={day}>
          <th scope="row">{day}</th><td>{hours.recoleta[index].join('–')}</td><td>{hours.palermo[index].join('–')}</td>
        </tr>)}</tbody>
      </table>
      <p>{before}<Link href={localizeHref('/reservar', locale)}>{bookLabel}</Link>{after}</p>
    </>;
  }
  if (item.id === 'hours') return <p>{getHoursFaqAnswer(item.answer, locale, hours)}</p>;
  const [link] = links[english ? 'en' : 'es'][item.id] ?? [];
  if (!link || !item.answer.includes(link[0])) return <p>{item.answer}</p>;
  const [label, href] = link;
  const start = item.answer.lastIndexOf(label);
  const target = href.startsWith('/') ? localizeHref(href, locale) : href;
  return <p>{item.answer.slice(0, start)}<Link href={target}>{label}</Link>{item.answer.slice(start + label.length)}</p>;
}
