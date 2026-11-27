import "@/app/[locale]/sass/pages/reservar.scss";
import { FooterMini } from "../components/FooterMini";
import { Navbar } from "../components/Navbar";
import { TurneraComponent } from "../components/TurneraComponent";
import { buildFaqPageJsonLd, createGenerateMetadata } from "@/app/lib/seo";
import { getLocaleMessages } from "@/app/lib/localeMessages";
import { areBookingDepositsEnabled, getBookingDepositAmount } from '@/app/lib/bookingDepositConfig.mjs';
import { BOOKING_DEPOSIT_AMOUNT } from '@/app/lib/bookingDepositPolicy.mjs';

export const generateMetadata = createGenerateMetadata("/reservar");

export default async function Reservar({ params }) {
    const { locale } = await params;
    const messages = getLocaleMessages(locale);
    const faqItems = messages.booking.faq.items;
    const bookingDepositsEnabled = areBookingDepositsEnabled();

    return <>
        <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
                __html: JSON.stringify(buildFaqPageJsonLd(faqItems)),
            }}
        />
        <Navbar />
        <TurneraComponent bookingDepositsEnabled={bookingDepositsEnabled}
            bookingDepositAmount={bookingDepositsEnabled ? getBookingDepositAmount() : BOOKING_DEPOSIT_AMOUNT} />
        <FooterMini />
    </>
}
