import {getLocale, getTranslations} from 'next-intl/server';
import {connection} from 'next/server';
import {getPublicPricesForRender} from '@/app/lib/publicPrices';
import {getPriceForPlayers} from '@/app/lib/bookingPricing.mjs';
import {LinkComponent as LocalLink} from './LinkComponent';

export async function VenuePrices({id}) {
  await connection();
  const locale = await getLocale();
  const t = await getTranslations('common.prices');
  const [first, second] = t('title').split('\n');
  const prices = await getPublicPricesForRender();
  const amounts = [2, 3, 4, 5, 6].map(players => getPriceForPlayers(prices, players, null));
  const english = locale === 'en';
  const formatter = new Intl.NumberFormat(english ? 'en-US' : 'es-AR');

  return <section id={id}>
    <h2>{first} <br /> {second}</h2>
    {amounts.every(amount => amount != null) ? <figure className="venuePricesTable">
      <div>{amounts.map((amount, index) => {
        const players = index + 2;
        const quantity = players === 6 ? `6 ${english ? 'or more' : 'o más'}` : players;
        return <p key={players}>{quantity} {english ? 'players' : 'jugadores'}
          <span>$ {formatter.format(amount)} {english ? 'each' : 'c/u'}</span>
        </p>;
      })}</div>
      <figcaption>{english ? 'Prices per person by debit card or bank transfer. Credit card prices exclude VAT.' : 'Precios por persona con débito o transferencia. Con tarjeta de crédito, el precio no incluye IVA.'}</figcaption>
    </figure> : <div className="venuePricesFallback"><p><LocalLink href="/precios">{english ? 'See current prices' : 'Consultá los precios actualizados'}</LocalLink></p></div>}
  </section>;
}
