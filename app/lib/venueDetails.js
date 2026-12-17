import {DEFAULT_VENUE_HOURS} from './venueHoursModel.mjs';

export const venues = {
  recoleta: {
    name: 'Recoleta',
    address: 'Paraná 1022',
    postalCode: 'C1018',
    telephone: '+54 9 11 6499-0581',
    tel: '+5491164990581',
    map: 'https://maps.app.goo.gl/fWmcbpJ12GNTUyL56',
    rating: 4.8,
    reviewCount: 3512,
  },
  palermo: {
    name: 'Palermo',
    address: 'Av. Santa Fe 4569',
    postalCode: 'C1425',
    telephone: '+54 9 11 5145-0354',
    tel: '+5491151450354',
    map: 'https://maps.app.goo.gl/waS9NMFjGD4RXT9F6',
    rating: 5,
    reviewCount: 456,
  },
};

export const venueDays = {
  es: ['Lunes a jueves', 'Viernes', 'Sábados', 'Domingos'],
  en: ['Monday to Thursday', 'Friday', 'Saturday', 'Sunday'],
};

const schemaDays = [['Monday', 'Tuesday', 'Wednesday', 'Thursday'], ['Friday'], ['Saturday'], ['Sunday']];

export function getVenueHours(venue, locale, hours = DEFAULT_VENUE_HOURS) {
  return hours[venue].map(([first, last], index) => `${venueDays[locale][index]}: ${first}–${last}`);
}

export function getVenueOpeningHours(venue, hours = DEFAULT_VENUE_HOURS) {
  return hours[venue].map(([opens, closes], index) => ({
    '@type': 'OpeningHoursSpecification',
    dayOfWeek: schemaDays[index],
    opens,
    closes,
  }));
}

export function getHoursFaqParts(answer, locale) {
  const footerStart = answer.lastIndexOf(locale === 'en' ? 'See available times' : 'Los turnos libres');
  const intro = answer.slice(0, footerStart).split(' Recoleta:')[0].trim();
  const footer = answer.slice(footerStart);
  return {intro, footer};
}

export function getHoursFaqAnswer(answer, locale, hours) {
  const {intro, footer} = getHoursFaqParts(answer, locale);
  return `${intro} ${Object.keys(venues).map(key => `${venues[key].name}: ${getVenueHours(key, locale, hours).join('; ')}.`).join(' ')} ${footer}`;
}
