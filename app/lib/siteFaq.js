import es from './siteFaq.es.json';
import en from './siteFaq.en.json';

const pageQuestions = {
  home: ['price', 'deposit', 'english', 'age', 'scary', 'late', 'hours'],
  booking: ['payment', 'deposit', 'cancellation', 'reschedule', 'late', 'age'],
  birthdays: ['birthday-age', 'birthday-guests', 'cake', 'packages', 'large-group'],
  companies: ['corporate', 'capacity', 'large-group'],
};

export function getFaqGroups(locale) {
  return locale === 'en' ? en : es;
}

export function getPageFaq(locale, page) {
  const items = getFaqGroups(locale).flatMap(group => group.items);
  return pageQuestions[page].map(id => items.find(item => item.id === id));
}
