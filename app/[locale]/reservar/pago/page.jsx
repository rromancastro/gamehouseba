import '@/app/[locale]/sass/pages/reservar.scss';
import { Navbar } from '../../components/Navbar';
import { FooterMini } from '../../components/FooterMini';
import { BookingDepositResult } from './BookingDepositResult';

export const metadata = { title: 'Seña de reserva | Game House', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function BookingDepositPage({ params, searchParams }) {
    const { locale } = await params;
    const query = await searchParams;
    return <>
        <Navbar />
        <BookingDepositResult locale={locale} reference={query.reference || ''} token={query.token || ''}
            paymentId={query.payment_id || query.collection_id || ''} />
        <FooterMini />
    </>;
}
