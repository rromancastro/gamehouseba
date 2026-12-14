"use client";

import {useLocale} from 'next-intl';
import {FcGoogle} from 'react-icons/fc';
import {BIRTHDAY_MAPS, birthdayGoogleSummary} from '@/app/lib/birthdayModel.mjs';

export default function GoogleReviewBadge({summary = birthdayGoogleSummary()}) {
  const locale = useLocale();
  const english = locale === 'en';
  return <a className="birthdayGoogleBadge" href={BIRTHDAY_MAPS} target="_blank" rel="noopener noreferrer">
    <FcGoogle aria-hidden="true" />
      <strong>{new Intl.NumberFormat(english ? 'en-US' : 'es-AR', {minimumFractionDigits: 1, maximumFractionDigits: 1}).format(summary.rating)}</strong>
      <span className="birthdayGoogleBadge__stars" aria-hidden="true">★★★★★</span>
      <span>+{new Intl.NumberFormat(english ? 'en-US' : 'es-AR').format(summary.count)} {english ? 'reviews' : 'opiniones'}</span>
  </a>;
}
