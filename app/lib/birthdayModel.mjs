import {birthdayDefaultReviews} from './birthdayDefaultReviews.mjs';

export const BIRTHDAY_PACKS = ['full', 'smart', 'play'];
export const BIRTHDAY_PHONE = '5491153258977';
export const BIRTHDAY_MAPS = 'https://maps.app.goo.gl/Wx97Ysu39U3Gfkjj6';
export const birthdayGoogleSummary = () => ({rating: 4.8, count: 3516});
export const birthdayDefaults = () => ({
  prices: {full: 56000, smart: 43000, play: 29000},
  featured: 'full', reviews: structuredClone(birthdayDefaultReviews),
  googleSummary: birthdayGoogleSummary(),
});
const invalid = () => { throw Object.assign(new Error('Revisá los precios y las reseñas.'), {code: 'INVALID_BIRTHDAY_CONFIG'}); };
const text = (value, max, optional = false) => {
  if (typeof value !== 'string' || value.length > max || (!optional && !value.trim())) invalid();
  return value.trim();
};
export function validateBirthdayConfig(value) {
  if (!value || Object.keys(value).some(key => !['prices', 'featured', 'reviews', 'googleSummary'].includes(key))) invalid();
  const googleSummary = value.googleSummary === undefined ? birthdayGoogleSummary() : value.googleSummary;
  if (!googleSummary || Object.keys(googleSummary).some(key => !['rating', 'count'].includes(key)) ||
    typeof googleSummary.rating !== 'number' || !Number.isFinite(googleSummary.rating) || googleSummary.rating < 0 || googleSummary.rating > 5 || !Number.isInteger(googleSummary.rating * 10) ||
    !Number.isSafeInteger(googleSummary.count) || googleSummary.count < 0 || googleSummary.count > 1000000000) invalid();
  if (!value.prices || Object.keys(value.prices).length !== 3 || !BIRTHDAY_PACKS.includes(value.featured)) invalid();
  const prices = Object.fromEntries(BIRTHDAY_PACKS.map(key => {
    const amount = value.prices[key];
    if (typeof amount !== 'number' || !Number.isInteger(amount) || amount <= 0 || amount > 10000000) invalid();
    return [key, amount];
  }));
  if (!Array.isArray(value.reviews) || value.reviews.length < 1 || value.reviews.length > 12) invalid();
  const reviews = value.reviews.map(review => {
    if (!review || Object.keys(review).some(key => !['id', 'name', 'date', 'stars', 'text', 'url', 'description', 'time', 'status'].includes(key))) invalid();
    const id = text(review.id, 80);
    if (!/^[a-zA-Z0-9_-]+$/.test(id)) invalid();
    const date = text(review.date, 10, true);
    if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)) invalid();
    if (!Number.isInteger(review.stars) || review.stars < 1 || review.stars > 5) invalid();
    const url = text(review.url, 1000);
    let target;
    try { target = new URL(url); } catch { invalid(); }
    if (target.protocol !== 'https:' || target.username || target.password ||
      !['maps.app.goo.gl', 'goo.gl', 'google.com', 'www.google.com', 'maps.google.com'].includes(target.hostname)) invalid();
    return {id, name: text(review.name, 160), date, stars: review.stars, text: text(review.text, 5000), url,
      description: text(review.description ?? '', 160, true), time: text(review.time ?? '', 80, true), status: text(review.status ?? '', 80, true)};
  });
  if (new Set(reviews.map(review => review.id)).size !== reviews.length) invalid();
  return {prices, featured: value.featured, reviews, googleSummary: {rating: googleSummary.rating, count: googleSummary.count}};
}
export function birthdayChanges(before, after) {
  const changes = [];
  for (const pack of BIRTHDAY_PACKS) if (before.prices[pack] !== after.prices[pack]) changes.push({field: `prices.${pack}`, before: before.prices[pack], after: after.prices[pack]});
  if (before.featured !== after.featured) changes.push({field: 'featured', before: before.featured, after: after.featured});
  for (const key of ['rating', 'count']) {
    const previous = (before.googleSummary || birthdayGoogleSummary())[key];
    const next = (after.googleSummary || birthdayGoogleSummary())[key];
    if (previous !== next) changes.push({field: `googleSummary.${key}`, before: previous, after: next});
  }
  if (JSON.stringify(before.reviews) !== JSON.stringify(after.reviews)) changes.push({field: 'reviews', before: before.reviews, after: after.reviews});
  return changes;
}
export function birthdayWhatsApp({pack = 'full', date = '', children = '', locale = 'es'} = {}) {
  const name = `Cumple ${(BIRTHDAY_PACKS.includes(pack) ? pack : 'full').replace(/^./, c => c.toUpperCase())}`;
  let formatted = '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const day = new Date(date + 'T12:00:00Z');
    if (!Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === date) {
      const weekday = new Intl.DateTimeFormat(locale === 'es' ? 'es-AR' : 'en-GB', {weekday: 'short', timeZone: 'UTC'}).format(day);
      formatted = `${weekday} ${date.slice(8, 10)}/${date.slice(5, 7)}`;
    }
  }
  const message = locale === 'es'
    ? `¡Hola! Quiero consultar por un ${name}${formatted ? ` para el ${formatted}` : ''}.${children ? ` Somos ${children} chicos.` : ''}`
    : `Hi! I'd like to ask about ${name}${formatted ? ` on ${formatted}` : ''}.${children ? ` There are ${children} children.` : ''}`;
  return `https://wa.me/${BIRTHDAY_PHONE}?text=${encodeURIComponent(message)}`;
}
export function trackBirthdayWhatsApp(pack, source, target = globalThis.window) {
  try { if (target) { target.dataLayer = target.dataLayer || []; target.dataLayer.push({event: 'birthday_whatsapp_click', birthday_pack: pack, source}); } } catch { /* Analytics never blocks a consultation. */ }
}
