"use client";

import {usePathname} from 'next/navigation';

export function SkipToContent({locale}) {
  const pathname = usePathname();
  if (pathname.split('/').includes('admin')) return null;
  return <a className="siteSkipLink" href="#main-content">{locale === 'en' ? 'Skip to content' : 'Saltar al contenido'}</a>;
}
