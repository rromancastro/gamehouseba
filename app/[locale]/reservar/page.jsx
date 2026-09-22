import "@/app/[locale]/sass/pages/reservar.scss";
import { FooterMini, Navbar, TurneraComponent } from "../components";
import { buildFaqPageJsonLd, createGenerateMetadata } from "@/app/lib/seo";
import { getLocaleMessages } from "@/app/lib/localeMessages";

export const generateMetadata = createGenerateMetadata("/reservar");

export default async function Reservar({ params }) {
    const { locale } = await params;
    const messages = getLocaleMessages(locale);
    const faqItems = messages.booking.faq.items;

    return <>
        <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
                __html: JSON.stringify(buildFaqPageJsonLd(faqItems)),
            }}
        />
        <Navbar />
        <TurneraComponent />
        <FooterMini />
    </>
}
