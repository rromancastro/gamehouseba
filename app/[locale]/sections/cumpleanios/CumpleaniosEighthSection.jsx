"use client";
import {useEffect, useRef, useState} from 'react';
import {useLocale, useTranslations} from 'next-intl';
import {SixthSectionCard} from '../../components/SixthSectionCard';
import {GoDot, GoDotFill} from 'react-icons/go';
import {IoIosArrowBack, IoIosArrowForward} from 'react-icons/io';
import GoogleReviewBadge from '../../components/GoogleReviewBadge';

const themes = [
  ['#FFB9F4', '100px', '#9B3FAA', 'M'], ['#0092FA', '8px', '#C6EF4C', 'M'],
  ['#C6EF4C', '48px', '#00E1A6', 'S'], ['#FFB9F4', '0', '#0092FA', 'A'],
  ['#F8773D', '100px', '#0092FA', 'S'], ['#00E1A6', '0', '#9B3FAA', 'M'],
  ['#0092FA', '100px', '#F8773D', 'M'],
];
export const CumpleaniosEighthSection = ({title, items, googleSummary}) => {
  const t = useTranslations('common.reviews');
  const locale = useLocale();
  const reviews = items || t.raw('birthdayItems');
  const count = reviews.length;
  const [position, setPosition] = useState(count);
  const [animate, setAnimate] = useState(true);
  const moving = useRef(false);
  const active = ((position % count) + count) % count;
  useEffect(() => {
    if (animate) return;
    let secondFrame;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => setAnimate(true));
    });
    return () => { cancelAnimationFrame(firstFrame); cancelAnimationFrame(secondFrame); };
  }, [animate]);
  function move(direction) {
    if (!direction || moving.current || !animate || count < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setAnimate(false);
      setPosition(count + ((active + direction + count) % count));
      return;
    }
    moving.current = true;
    setPosition(current => current + direction);
  }
  function select(index) {
    let distance = (index - active + count) % count;
    if (distance > count / 2) distance -= count;
    move(distance);
  }
  function settle(event) {
    if (event.target !== event.currentTarget || event.propertyName !== 'transform') return;
    moving.current = false;
    if (position < count || position >= count * 2) {
      setAnimate(false);
      setPosition(count + active);
    }
  }
  return <section id="reviewsCarousel">
    <div className="birthdayReviewHeading"><h2>{title || t('someCommentsTitle')}</h2><GoogleReviewBadge summary={googleSummary} /></div>
    <div id="reviewsCarouselCardsContainer" onTransitionEnd={settle} style={{transition: animate ? undefined : 'none', transform: 'translateX(' + (((count * 3 - 1) / 2 - position) * 388) + 'px)'}}>
      {[...reviews, ...reviews, ...reviews].map((review, virtualIndex) => {
        const index = virtualIndex % count;
        const duplicate = virtualIndex < count || virtualIndex >= count * 2;
        const [bgColor, bRadius, imageBgColor, initial] = themes[index % themes.length];
        const card = <SixthSectionCard position="relative" bgColor={bgColor} bRadius={bRadius} width={360}
          opacity={1} cardOpacity={active === index ? 1 : .5} name={review.name} imageUrl={review.name.slice(0, 1).toUpperCase() || initial} imageBgColor={imageBgColor}
          userDesc={review.description} reviewTime={review.date ? new Intl.DateTimeFormat(locale === 'es' ? 'es-AR' : 'en-GB', {dateStyle: 'medium', timeZone: 'UTC'}).format(new Date(review.date + 'T12:00:00Z')) : review.time}
          reviewStatus={review.status} opinion={review.text || review.opinion} rating={review.stars || 5} googleLogo />;
        return items ? <div className="birthdayReviewLink" key={`${virtualIndex}-${review.id}`} role="button"
          aria-hidden={duplicate || undefined} tabIndex={duplicate ? -1 : undefined}
          aria-label={"Resena de " + review.name} onClick={() => select(index)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); select(index); } }}>{card}</div>
          : <div key={`${virtualIndex}-${review.name}`} aria-hidden={duplicate || undefined} onClick={() => select(index)}>{card}</div>;
      })}
    </div>
    <div id="carouselController">
      <button type="button" className="carouselControllerIcon" aria-label={locale === 'es' ? 'Reseña anterior' : 'Previous review'} onClick={() => move(-1)}><IoIosArrowBack /></button>
      {reviews.map((review, index) => <button type="button" key={review.id || review.name} aria-label={(locale === 'es' ? 'Ver reseña ' : 'Show review ') + (index + 1)} aria-pressed={active === index} onClick={() => select(index)}>{active === index ? <GoDotFill /> : <GoDot />}</button>)}
      <button type="button" className="carouselControllerIcon" aria-label={locale === 'es' ? 'Reseña siguiente' : 'Next review'} onClick={() => move(1)}><IoIosArrowForward /></button>
    </div>
  </section>;
};
