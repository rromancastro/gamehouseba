"use client";
import { useLocale, useTranslations } from 'next-intl';
import { estimateBookingPrice } from '@/app/lib/bookingPricing.mjs';

export function BookingPriceSimulator({ prices, cashDiscount, isLoading, players, onPlayersChange }) {
  const t = useTranslations('booking.priceSimulator');
  const locale = useLocale();
  const estimate = estimateBookingPrice(prices, players, cashDiscount);
  const format = amount => isLoading || amount == null ? '—' : '$' +
    new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'es-AR').format(amount);

  return <section className="booking-price-simulator" aria-labelledby="price-simulator-title" aria-busy={isLoading}>
    <h2 id="price-simulator-title">{t('title')}</h2>
    <div className="booking-price-simulator__people">
      <label htmlFor="price-simulator-players">{t('people')}</label>
      <div className="booking-price-simulator__counter">
        <button type="button" aria-label={t('removePerson')} disabled={players <= 2} onClick={() => onPlayersChange(Math.max(2, players - 1))}>−</button>
        <output id="price-simulator-players">{players}</output>
        <button type="button" aria-label={t('addPerson')} disabled={players >= 8} onClick={() => onPlayersChange(Math.min(8, players + 1))}>+</button>
      </div>
    </div>
    <div className="booking-price-simulator__prices" aria-live="polite" aria-atomic="true">
      <div className="booking-price-simulator__unit">
        <p>{t('perPerson')}</p>
        <strong className="booking-price-simulator__amount">{format(estimate?.unitPrice)}</strong>
        <p className="booking-price-simulator__code">{t('code')} SOLO_EFECTIVO: <strong>{format(estimate?.cashUnitPrice)}</strong></p>
      </div>
      <div className="booking-price-simulator__totals">
        <p>{t('total')}: {format(estimate?.total)}</p>
        <p>{t('cash')}: {format(estimate?.cashTotal)}</p>
      </div>
    </div>
    {(isLoading || !estimate) && <p className="booking-price-simulator__status" role="status">{t(isLoading ? 'loading' : 'unavailable')}</p>}
  </section>;
}
