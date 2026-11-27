import "@/app/[locale]/sass/pages/reservar.scss";
import { FooterMini } from "../components/FooterMini";
import { Navbar } from "../components/Navbar";
import { TurneraComponent } from "../components/TurneraComponent";
import { buildFaqPageJsonLd, createGenerateMetadata } from "@/app/lib/seo";
import { getLocaleMessages } from "@/app/lib/localeMessages";
import { getBookingDepositAmount } from '@/app/lib/bookingDepositConfig.mjs';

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
        <TurneraComponent bookingDepositAmount={getBookingDepositAmount()} />
        <FooterMini />
    </>
}
