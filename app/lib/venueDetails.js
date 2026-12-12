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
    hours: [['16:15', '22:30'], ['15:00', '23:45'], ['10:00', '23:45'], ['11:00', '22:30']],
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
    hours: [['16:00', '22:00'], ['14:30', '23:30'], ['10:00', '23:30'], ['10:00', '22:00']],
  },
};

export const venueDays = {
  es: ['Lunes a jueves', 'Viernes', 'Sábados', 'Domingos'],
  en: ['Monday to Thursday', 'Friday', 'Saturday', 'Sunday'],
};

const schemaDays = [['Monday', 'Tuesday', 'Wednesday', 'Thursday'], ['Friday'], ['Saturday'], ['Sunday']];

export function getVenueHours(venue, locale) {
  return venues[venue].hours.map(([first, last], index) => `${venueDays[locale][index]}: ${first}–${last}`);
}

export function getVenueOpeningHours(venue) {
  return venues[venue].hours.map(([opens, closes], index) => ({
    '@type': 'OpeningHoursSpecification',
    dayOfWeek: schemaDays[index],
    opens,
    closes,
  }));
}
