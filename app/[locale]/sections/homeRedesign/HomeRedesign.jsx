"use client";

import {useEffect, useId, useRef, useState} from 'react';
import Image from 'next/image';
import {useLocale, useTranslations} from 'next-intl';
import {GoDot, GoDotFill} from 'react-icons/go';
import {IoIosArrowBack, IoIosArrowForward} from 'react-icons/io';
import {LinkComponent as LocalLink} from '../../components/LinkComponent';
import {Video} from '../../components/Video';
import {Textura} from '../../components/Textura';
import {Star} from '../../components/Star';
import {fetchPublicPricing} from '@/app/lib/publicPricesClient';
import {getPriceForPlayers} from '@/app/lib/bookingPricing.mjs';
import {homeRedesignCopy, redesignedRooms} from './content';
import {homeReviews} from './reviews';
import {getPageFaq} from '@/app/lib/siteFaq';
import {FaqAnswer} from '../../components/FaqAnswer';
import {FaqSchema} from '../../components/FaqSchema';
import {useFaqAccordion} from '../../components/FaqAccordionProvider';

const reviewHref = 'https://maps.app.goo.gl/fWmcbpJ12GNTUyL56';
const mediaDescriptions = {
  es: {
    hero: 'Grupo jugando un escape room en Game House, Buenos Aires',
    palermo: 'The Barber Shop, escape room en Palermo con ambientación de Nueva York',
    plans: ['Cumpleaños en un escape room de Game House', 'Team building en escape room para empresas', 'Gift Card de Game House para regalar un escape room'],
  },
  en: {
    hero: 'A group playing an escape room at Game House in Buenos Aires',
    palermo: 'The Barber Shop, a New York themed escape room in Palermo',
    plans: ['Birthday party at a Game House escape room', 'Escape room team building for companies', 'Game House Gift Card for an escape room experience'],
  },
};

function useFourPlayerPrice() {
  const [price, setPrice] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    fetchPublicPricing(controller.signal).then(({prices}) => {
      setPrice(getPriceForPlayers(prices, 4, null));
    }).catch(() => {});
    return () => controller.abort();
  }, []);
  return price;
}

function HeroPrice({copy, locale}) {
  const price = useFourPlayerPrice();
  return <p className="newHomeHero__price"><LocalLink href="/precios">
    {price == null ? (locale === 'es' ? 'Consultá los precios actualizados' : 'See current prices') : <>
      {`$${new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'es-AR').format(price)} `}
      <span className="newHomeHero__priceDesktop">{copy.price}</span>
      <span className="newHomeHero__priceMobile">{locale === 'es' ? 'por persona en grupo de 4 (transferencia o débito)' : 'per person in a group of 4 (bank transfer or debit card)'}</span>
    </>}
  </LocalLink></p>;
}

function HomeHero({copy, locale}) {
  return <header className="newHomeHero">
    <Video src="/home/heroVideo.mp4" eager className="newHomeHero__video" description={mediaDescriptions[locale].hero} />
    <div className="newHomeHero__shade" />
    <div className="newHomeHero__content newHomeContainer">
      <h1><span className="newHomeEyebrow">{copy.eyebrow}</span>{' '}{copy.title}</h1>
      <p className="newHomeHero__subtitle">{copy.subtitle}</p>
      <div className="newHomeHero__facts"><span>60 {locale === 'es' ? 'minutos' : 'minutes'}</span><span>2 {locale === 'es' ? 'a 8 jugadores' : 'to 8 players'}</span><span>Recoleta {locale === 'es' ? 'y' : '&'} Palermo</span></div>
      <LocalLink className="newHomeButton" href="/reservar">{copy.button}</LocalLink>
      <HeroPrice copy={copy} locale={locale} />
      <a className="newHomeHero__reviews" href={reviewHref} target="_blank" rel="noopener noreferrer">★ {copy.reviews}</a>
    </div>
  </header>;
}

function FirstVisit({copy}) {
  return <section className="newHomeIntro newHomePanel" aria-labelledby="new-home-intro">
    <div>
      <h2 id="new-home-intro">{copy.title}</h2>
      <p className="newHomeIntro__lead">{copy.lead}</p>
      <p className="newHomeIntro__body">{copy.body}</p>
    </div>
    <div className="newHomeIntro__features">
      {copy.features.map(([title, text], index) => <article className={`newHomeFeature newHomeFeature--${index}`} key={title}>
        <h3>{title}</h3><p>{text}</p>
      </article>)}
    </div>
  </section>;
}

function FloatingClock() {
  return <div className="newHomeFloatingClock" aria-hidden="true">
    <div className="newHomeFloatingClock__motion">
      <Image src="/home/illustrations/faq-clock.svg" alt="" width={340} height={300} />
      <div className="newHomeFloatingClock__sparkles">
        <Star width="24px" opacity={1} top="10%" right="15%" />
        <Star width="18px" opacity={1} top="40%" right="85%" />
        <Star width="28px" opacity={1} top="70%" right="8%" />
      </div>
    </div>
  </div>;
}

function RoomCollection({copy, descriptions, button}) {
  const [site, setSite] = useState('all');
  const locale = useLocale();
  const roomTranslations = useTranslations('rooms');
  const roomList = roomTranslations.raw('list');
  return <section className="newHomeRooms" aria-labelledby="new-home-rooms">
    <div className="newHomeRooms__heading">
      <div><h2 id="new-home-rooms">{copy.title}</h2><p>{copy.subtitle}</p></div>
      <div className="newHomeFilters" role="group" aria-label={copy.title}>
        {['all', 'recoleta', 'palermo'].map(value => <button type="button" key={value} aria-pressed={site === value} onClick={() => setSite(value)}>
          {value === 'all' ? copy.all : value === 'recoleta' ? 'Recoleta' : 'Palermo'}
        </button>)}
      </div>
    </div>
    <div className="newHomeRooms__grid">
      {redesignedRooms.map((room, index) => {
        if (site !== 'all' && room.site !== site) return null;
        const translation = roomList.find(item => item.key === room.key);
        const name = translation?.name || room.name;
        const venue = room.site === 'palermo' ? 'Palermo' : 'Recoleta';
        const photoAlt = locale === 'es' ? `Sala ${name}, escape room en ${venue}` : `${name}, escape room in ${venue}`;
        return <article className="newHomeRoom" key={room.key} style={{'--mobile-room-order': ['theBarberShop', 'elOtroLado', 'operacionMedellin', 'infiltrados', 'laGranEstafa', 'guardian', 'paranaAirlines'].indexOf(room.key)}}>
          <Textura select={room.texture} />
          <LocalLink href={room.href} className="newHomeRoom__photo">
            <Image src={room.image} alt={photoAlt} width={400} height={280} sizes="(max-width: 390px) 22vw, (max-width: 760px) 84px, (max-width: 900px) 45vw, 23vw" />
          </LocalLink>
          <div className="newHomeRoom__content">
            <div className="newHomeRoom__location"><span className="newHomeRoom__site">{room.site === 'palermo' ? `Palermo · ${copy.new}` : 'Recoleta'}</span>
              {room.first && <span>{copy.first}</span>}
            </div>
            <LocalLink href={room.href}><h3>{name} <span aria-hidden="true">›</span></h3></LocalLink>
            <p>{descriptions[index]}</p>
            <div className="newHomeRoom__facts">
              <span><span className="newHomeRoom__mobileSite">{venue} · </span>{translation?.players || room.players} {copy.players}</span>
              <span>60 min</span>
            </div>
            <div className="newHomeRoom__actions">
              <LocalLink className="newHomeButton newHomeButton--purple" href={`/reservar?sala=${room.key}`}>{copy.times}</LocalLink>
              <LocalLink className="newHomeButton newHomeButton--outline" href={room.href}>
                <span className="newHomeRoom__desktopLabel">{copy.more}</span>
                <span className="newHomeRoom__mobileLabel">{locale === 'es' ? 'Ver sala' : 'View room'} <span aria-hidden="true">›</span></span>
              </LocalLink>
            </div>
          </div>
        </article>;
      })}
      <article className="newHomeRoomHelp">
        <h3>{copy.helpTitle}</h3><p>{copy.helpText}</p>
        <FloatingClock />
        <LocalLink className="newHomeButton newHomeButton--purple" href="/reservar">{button}</LocalLink>
      </article>
    </div>
  </section>;
}

function SocialProof({copy}) {
  const locale = useLocale();
  const [activeReview, setActiveReview] = useState(0);
  const [hovered, setHovered] = useState(false);
  const touchStart = useRef(null);
  const changeReview = direction => setActiveReview(index => (index + direction + homeReviews.length) % homeReviews.length);
  useEffect(() => {
    if (hovered) return;
    const timer = setTimeout(() => setActiveReview(index => (index + 1) % homeReviews.length), 5000);
    return () => clearTimeout(timer);
  }, [hovered, activeReview]);
  return <section className="newHomeProof" aria-label={copy.hero.reviews}
    onPointerEnter={event => { if (event.pointerType === 'mouse') setHovered(true); }}
    onPointerLeave={event => { if (event.pointerType === 'mouse') setHovered(false); }}>
    <div className="newHomeProof__top">
      <div className="newHomeStat newHomeStat--rating"><strong>{locale === 'es' ? '4,8' : '4.8'} ★</strong><span>{copy.stats.reviews}</span></div>
      <div className="newHomeStat newHomeStat--players"><strong>+200K</strong><span>{copy.stats.players}</span></div>
      <div className="newHomeStat newHomeStat--sites"><strong>2</strong><span>{copy.stats.sites}</span></div>
      <div className="newHomeStat newHomeStat--since"><strong>{copy.stats.since}<br />2018</strong><span>{copy.stats.city}</span></div>
    </div>
    <div className="newHomeProof__reviews" role="group" aria-roledescription={locale === 'es' ? 'carrusel' : 'carousel'} aria-label={copy.stats.more}
      onTouchStart={event => { touchStart.current = {x: event.touches[0].clientX, y: event.touches[0].clientY}; }}
      onTouchCancel={() => { touchStart.current = null; }}
      onTouchEnd={event => {
        if (!touchStart.current) return;
        const dx = event.changedTouches[0].clientX - touchStart.current.x;
        const dy = event.changedTouches[0].clientY - touchStart.current.y;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) changeReview(dx < 0 ? 1 : -1);
        touchStart.current = null;
      }}
      onKeyDown={event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        const direction = event.key === 'ArrowRight' ? 1 : -1;
        const next = (activeReview + direction + homeReviews.length) % homeReviews.length;
        event.currentTarget.querySelector(`[data-review-index="${next}"]`)?.focus({preventScroll: true});
        changeReview(direction);
      }}>
      {homeReviews.map(([text, author], index) => {
        const half = Math.floor(homeReviews.length / 2);
        const distance = (index - activeReview + homeReviews.length + half) % homeReviews.length - half;
        return <button type="button" key={author}
          className={`newHomeReview${distance === 0 ? ' newHomeReview--active' : ''}`}
          data-review-index={index}
          style={{'--review-offset': distance}}
          aria-hidden={Math.abs(distance) > 1} tabIndex={Math.abs(distance) > 1 ? -1 : 0}
          aria-pressed={distance === 0} onClick={() => setActiveReview(index)}>
          <span className="newHomeStars" aria-label="5/5">★★★★★</span>
          <span className="newHomeReview__quote" lang="es">“{text}”</span>
          <span className="newHomeReview__author">{author} · {copy.googleReview}</span>
        </button>;
      })}
    </div>
    <div className="newHomeProof__dots" role="group" aria-label={locale === 'es' ? 'Elegir reseña' : 'Choose a review'}>
      <button type="button" className="newHomeProof__arrow"
        aria-label={locale === 'es' ? 'Reseña anterior' : 'Previous review'} onClick={() => changeReview(-1)}>
        <IoIosArrowBack aria-hidden="true" />
      </button>
      <div className="newHomeProof__dotItems">
      {homeReviews.map(([, author], index) => <button type="button" key={author}
        aria-label={`${locale === 'es' ? 'Ver reseña de' : 'Show review by'} ${author}`}
        aria-pressed={activeReview === index} onClick={() => setActiveReview(index)}>
        {activeReview === index ? <GoDotFill aria-hidden="true" /> : <GoDot aria-hidden="true" />}
      </button>)}
      </div>
      <button type="button" className="newHomeProof__arrow"
        aria-label={locale === 'es' ? 'Reseña siguiente' : 'Next review'} onClick={() => changeReview(1)}>
        <IoIosArrowForward aria-hidden="true" />
      </button>
    </div>
  </section>;
}

function BookingSteps({copy}) {
  return <section className="newHomeBooking">
    <div className="newHomeBooking__steps newHomePanel">
      <h2>{copy.title}</h2>
      <ol>{copy.steps.map(([title, text]) => <li key={title}><p><strong>{title}</strong> {text}</p></li>)}</ol>
      <LocalLink className="newHomeButton" href="/reservar">{copy.button}</LocalLink>
    </div>
    <div className="newHomeCash"><h3>{copy.cash}</h3><p>{copy.codeBefore} <LocalLink href="/reservar"><code>SOLO_EFECTIVO</code></LocalLink> {copy.codeAfter}</p></div>
  </section>;
}

function GroupPlans({copy}) {
  const locale = useLocale();
  const mobileButtons = locale === 'es' ? ['Ver packs', 'Cotizar evento', 'Comprar'] : ['See packages', 'Get a quote', 'Buy'];
  const mobileCompanyLabel = locale === 'es' ? 'Empresas' : 'Companies';
  const illustrations = ['birthday', 'corporate', 'gift-card'];
  const destinations = ['/cumpleanios', '/empresas', '/gift-card'];
  return <section className="newHomePlans" aria-labelledby="new-home-plans">
    <h2 id="new-home-plans">{copy.title}</h2>
    <div className="newHomePlans__grid">{copy.cards.map(([title, description, button], index) => <article className={`newHomePlan newHomePlan--${index}`} key={title}>
      <div className="newHomePlan__artwork">
        <Image src={`/home/illustrations/${illustrations[index]}.svg`} alt={mediaDescriptions[locale].plans[index]} width={380} height={300} />
        <div className="newHomePlan__sparkles" aria-hidden="true">
          <Star width="24px" opacity={1} top="12%" right="14%" />
          <Star width="30px" opacity={1} top="40%" right="84%" />
          <Star width="20px" opacity={1} top="68%" right="10%" />
          <Star width="18px" opacity={1} top="3%" right="67%" />
        </div>
      </div>
      <div className="newHomePlan__content">
        <h3>{title}</h3>
        <div className="newHomePlan__details">
          <p>{index === 1 ? <>
            <span className="newHomePlan__desktopLabel">{description}</span>
            <span className="newHomePlan__mobileLabel">{mobileCompanyLabel}</span>
          </> : description}</p>
          <LocalLink className={`newHomeButton${index === 2 ? ' newHomeButton--purple' : ' newHomeButton--orange'}`} href={destinations[index]}>
            <span className="newHomePlan__desktopLabel">{button}</span>
            <span className="newHomePlan__mobileLabel">{mobileButtons[index]} <span aria-hidden="true">→</span></span>
          </LocalLink>
        </div>
      </div>
    </article>)}</div>
  </section>;
}

function PalermoSpotlight({copy}) {
  const locale = useLocale();
  return <section className="newHomePalermo">
    <Video src="/newyork/newyork.mp4" className="newHomePalermo__video" description={mediaDescriptions[locale].palermo} />
    <div className="newHomePalermo__content">
      <p className="newHomePalermo__badge">★★★★★ {copy.badge}</p>
      <h2><span>{copy.eyebrow}</span><strong>{copy.title}</strong><span className="newHomePalermo__desktop">{copy.subtitle}</span></h2>
      <LocalLink className="newHomeButton newHomePalermo__desktopLink" href="/palermo">{copy.button}</LocalLink>
      <div className="newHomePalermo__details">
        {locale === 'es' ? 'Sede Palermo' : 'Palermo venue'} · Av. Santa Fe 4569 ·{' '}
        <LocalLink href="/palermo">{locale === 'es' ? 'Descubrir' : 'Discover'} <span aria-hidden="true">→</span></LocalLink>
      </div>
    </div>
  </section>;
}

function HomeQuestions({copy}) {
  const {openId, setOpenId} = useFaqAccordion();
  const faqId = useId();
  const locale = useLocale();
  const price = useFourPlayerPrice();
  const currentPrice = price == null ? '' : locale === 'es'
    ? `Para un grupo de 4 personas, el precio es de $${new Intl.NumberFormat('es-AR').format(price)} por persona pagando por transferencia o débito. `
    : `For a group of 4, the price is ARS $${new Intl.NumberFormat('en-US').format(price)} per person by bank transfer or debit card. `;
  const items = getPageFaq(locale, 'home').map(item => item.id === 'price'
    ? {...item, answer: currentPrice + item.answer}
    : item);
  return <section className="newHomeFaq" aria-labelledby="new-home-faq">
    <FaqSchema items={items} />
    <div className="newHomeFaq__intro"><h2 id="new-home-faq">{copy.title}</h2><p>{copy.subtitle}</p>
      <FloatingClock />
      <LocalLink className="newHomeButton newHomeButton--aqua" href="/faq">{copy.button} →</LocalLink>
    </div>
    <div className="newHomeFaq__items">{items.map((item, index) => {
      const {question} = item;
      const questionId = `${faqId}-question-${index}`;
      const answerId = `${faqId}-answer-${index}`;
      const isOpen = openId === questionId;
      return <article className="newHomeFaq__item" key={question}
        onPointerEnter={event => { if (event.pointerType === 'mouse') setOpenId(questionId); }}>
        <h3><button type="button" id={questionId} aria-expanded={isOpen} aria-controls={answerId}
          onClick={() => setOpenId(current => current === questionId ? null : questionId)}
          onKeyDown={event => { if (event.key === 'Escape') setOpenId(current => current === questionId ? null : current); }}>
          {question}<span className="newHomeFaq__icon" aria-hidden="true">{isOpen ? '−' : '+'}</span>
        </button></h3>
        <div className={`newHomeFaq__answer${isOpen ? ' newHomeFaq__answer--open' : ''}`}
          id={answerId} role="region" aria-labelledby={questionId} aria-hidden={!isOpen} inert={!isOpen}>
          <div className="newHomeFaq__answerInner"><div className="newHomeFaq__answerCopy">
            <FaqAnswer item={item} locale={locale} showHoursTable />
          </div></div>
        </div>
      </article>;
    })}</div>
  </section>;
}

export function HomeRedesign() {
  const locale = useLocale();
  const copy = homeRedesignCopy[locale];
  return <main className="newHome" id="main-content" tabIndex={-1}>
    <HomeHero copy={copy.hero} locale={locale} />
    <div className="newHomeContainer newHomeSections">
      <FirstVisit copy={copy.intro} />
      <RoomCollection copy={copy.rooms} descriptions={copy.descriptions} button={copy.hero.button} />
      <SocialProof copy={copy} />
      <BookingSteps copy={copy.booking} />
      <GroupPlans copy={copy.plans} />
      <PalermoSpotlight copy={copy.palermo} />
      <HomeQuestions copy={copy.faq} />
    </div>
  </main>;
}
