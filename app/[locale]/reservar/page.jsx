import "@/app/[locale]/sass/pages/reservar.scss";
import { Navbar } from "../components/Navbar";
import { TurneraComponent } from "../components/TurneraComponent";
import { createGenerateMetadata } from "@/app/lib/seo";
import { SiteFaq } from "../components/SiteFaq";
import { areBookingDepositsEnabled, getBookingDepositAmount } from '@/app/lib/bookingDepositConfig.mjs';
import { BOOKING_DEPOSIT_AMOUNT } from '@/app/lib/bookingDepositPolicy.mjs';

export const generateMetadata = createGenerateMetadata("/reservar");

export default async function Reservar({ params }) {
    const { locale } = await params;
    const bookingDepositsEnabled = areBookingDepositsEnabled();

    return <>
        <Navbar />
        <span className="skipTarget" id="main-content" tabIndex={-1} />
        <TurneraComponent bookingDepositsEnabled={bookingDepositsEnabled}
            bookingDepositAmount={bookingDepositsEnabled ? getBookingDepositAmount() : BOOKING_DEPOSIT_AMOUNT} />
        <SiteFaq locale={locale} page="booking" />
    </>
}
