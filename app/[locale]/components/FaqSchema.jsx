import {buildFaqPageJsonLd} from '@/app/lib/faqSchema';

export function FaqSchema({items}) {
  const json = JSON.stringify(buildFaqPageJsonLd(items)).replace(/</g, '\\u003c');
  return <script type="application/ld+json" dangerouslySetInnerHTML={{__html: json}} />;
}
