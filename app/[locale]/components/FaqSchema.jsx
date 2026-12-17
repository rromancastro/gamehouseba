"use client";

import {buildFaqPageJsonLd} from '@/app/lib/faqSchema';
import {useLocale} from 'next-intl';
import {useVenueHours} from './VenueHoursProvider';
import {getHoursFaqAnswer} from '@/app/lib/venueDetails';

export function FaqSchema({items}) {
  const hours = useVenueHours();
  const locale = useLocale();
  const currentItems = items.map(item => item.id === 'hours' ? {...item, answer: getHoursFaqAnswer(item.answer, locale, hours)} : item);
  const json = JSON.stringify(buildFaqPageJsonLd(currentItems)).replace(/</g, '\\u003c');
  return <script type="application/ld+json" dangerouslySetInnerHTML={{__html: json}} />;
}
