import { notFound } from 'next/navigation';
import '@/app/[locale]/sass/pages/reservar.scss';
import { Navbar } from '../../components/Navbar';
import { BookingConfirmationPreview } from './BookingConfirmationPreview';

export const metadata = { title: 'Vista previa de confirmación', robots: { index: false, follow: false } };

export default function ConfirmationPreviewPage() {
    if (process.env.NODE_ENV !== 'development') notFound();
    return <>
        <Navbar />
        <BookingConfirmationPreview />
    </>;
}
