import "@/app/[locale]/sass/pages/cumpleanios.scss";
import "@/app/[locale]/sass/pages/birthdayRedesign.scss";
import { createGenerateMetadata } from "@/app/lib/seo";
import {birthdaysForRender} from '@/app/lib/birthdayServer';
import {SiteFaq} from '../components/SiteFaq';
import BirthdayRedesign from './BirthdayRedesign';
import {birthdayCopy} from './birthdayCopy';

export const generateMetadata = createGenerateMetadata("/cumpleanios");

export const dynamic = 'force-dynamic';

export default async function Cumpleanios({params}) {
    const {locale} = await params;
    const config = await birthdaysForRender();
    const copy = birthdayCopy[locale];
    const schema = {
        '@context': 'https://schema.org', '@type': 'Service', name: locale === 'es' ? 'Cumpleaños en Game House Recoleta' : 'Birthday parties at Game House Recoleta',
        serviceType: 'Escape room birthday party', provider: {'@type': 'EntertainmentBusiness', name: 'Game House Recoleta', address: {'@type': 'PostalAddress', streetAddress: 'Paraná 1022', addressLocality: 'Buenos Aires', addressRegion: 'CABA', addressCountry: 'AR'}},
        ...(config.prices ? {offers: Object.entries(config.prices).map(([pack, price]) => ({'@type': 'Offer', name: copy.packs[pack].name, description: copy.packs[pack].features.join('. '), price, priceCurrency: 'ARS', unitText: copy.perChild, url: `https://www.gamehouseba.com/${locale === 'en' ? 'en/birthdays' : 'es/cumpleanios'}#consulta-cumple`}))} : {}),
    };
    return <>
        <script type="application/ld+json" dangerouslySetInnerHTML={{__html: JSON.stringify(schema).replace(/</g, '\\u003c')}} />
        <BirthdayRedesign config={config} faq={<SiteFaq locale={locale} page="birthdays" />} />
    </>;
}
