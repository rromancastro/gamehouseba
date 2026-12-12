'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {useTranslations} from 'next-intl';
import {BookingConfirmation, ReservationHeader} from '../../components/BookingConfirmation';
import {useTranslatedSalas} from '../../helpers/useTranslatedSalas';
import {getBookingConfirmationDetails, formatBookingConfirmationPrice} from '@/app/lib/bookingConfirmationDetails.mjs';
import {downloadReservationPdf} from '@/app/lib/reservationPdf.mjs';
import { bookingStepPath } from '@/app/lib/bookingFlow';
import { countPlayers, trackDepositPurchase } from '@/app/lib/bookingAnalytics.mjs';
import { readBookingDepositStatusResponse, startBookingDepositPolling } from '@/app/lib/bookingDepositPolling.mjs';


export function BookingDepositResult({ locale, reference }) {
    const english = locale === 'en';
    const catalog = useTranslatedSalas();
    const barber = useTranslations('rooms.theBarberShop');
    const siteLabels = useTranslations('booking.roomCard').raw('sites');
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const [checking, setChecking] = useState(true);
    const check = useCallback(async (signal) => {
        const response = await fetch('/api/booking-deposit', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
            body: JSON.stringify({ reference }),
        });
        return readBookingDepositStatusResponse(response);
    }, [reference]);

    useEffect(() => {
        const controller = new AbortController();
        const stop = startBookingDepositPolling({ check, signal: controller.signal,
            onResult: setResult, onError: setError, onChecking: setChecking });
        return () => { controller.abort(); stop(); };
    }, [check]);

    const booking = result?.booking;
    const confirmed = result?.status === 'confirmed' && Boolean(booking?.bookingNumber);
    const details = confirmed ? getBookingConfirmationDetails({ booking, depositAmount: result.amount, locale,
        rooms: [...catalog, { key: 'theBarberShop', nombre: barber('name'), sede: 'palermo' }] }) : null;
    const bookingNumber = booking?.bookingNumber;
    const totalAmount = details?.totalAmount;
    const roomName = details?.roomName;
    const players = countPlayers(booking);
    const testMode = result?.testMode || result?.analyticsDisabled;
    useEffect(() => {
        if (!confirmed || testMode || !Number.isFinite(totalAmount)) return;
        let timer;
        let attempts = 0;
        const send = () => {
            const sent = trackDepositPurchase({ bookingNumber, value: totalAmount, roomName, players, testMode });
            if (!sent && ++attempts < 3) timer = setTimeout(send, 1000);
        };
        send();
        return () => clearTimeout(timer);
    }, [confirmed, bookingNumber, totalAmount, roomName, players, testMode]);
    const pending = !result || ['pending', 'processing'].includes(result.status);
    if (confirmed) {
        const siteLabel = siteLabels[details.siteKey] || '';
        const printReservation = () => downloadReservationPdf({
            siteAddress: details.siteAddress,
            basePrice: formatBookingConfirmationPrice(details.totalAmount),
            finalPrice: formatBookingConfirmationPrice(details.totalAmount),
            discountCode: '', locale, logoUrl: window.location.origin + '/logo-email.png',
            reservationNumber: details.reservationNumber, roomName: details.roomName, siteLabel,
            slotDate: details.pdfDate, slotTime: details.pdfTime,
            depositPaid: formatBookingConfirmationPrice(details.depositAmount),
            remainingBalance: formatBookingConfirmationPrice(details.balanceAmount),
        });
        return <main id="turneraComponent">
        <span className="skipTarget" id="main-content" tabIndex={-1} />
            <ReservationHeader />
            <BookingConfirmation roomName={details.roomName} siteLabel={siteLabel}
                timeLabel={details.timeLabel} dateLabel={details.dateLabel} reservationNumber={details.reservationNumber}
                totalAmount={details.totalAmount} email={details.customerEmail} onPrint={printReservation}
                depositAmount={details.depositAmount} balanceAmount={details.balanceAmount} testMode={result.testMode}
                roomKey={details.roomKey} players={players} siteAddress={details.siteAddress}
                startTime={booking.startTime || booking.event?.startTime || booking.slot?.startTime}
                endTime={booking.endTime || booking.event?.endTime || booking.slot?.endTime} />
        </main>;
    }

    return <main className="bookingDepositResult">
        <span className="skipTarget" id="main-content" tabIndex={-1} />
        <article aria-live="polite" aria-busy={checking}>
            <h1>{english ? 'Booking deposit' : 'Seña de tu reserva'}</h1>
                <p>{error ? (english ? 'There was a problem verifying your booking deposit. If you believe this is an error, contact us on WhatsApp.' : 'Hubo un problema al verificar el pago de tu se\u00f1a. Si cre\u00e9s que es un error, contactanos por WhatsApp.') : (result?.status === 'processing'
                    ? (english ? 'Your deposit was approved. We are confirming your booking; do not pay again.' : 'Tu seña fue aprobada. Estamos confirmando la reserva; no vuelvas a pagar.')
                    : pending
                    ? (english ? 'We are checking your payment with Mercado Pago. Your booking will be confirmed once the deposit is approved.' : 'Estamos verificando tu pago con Mercado Pago. La reserva se confirmará cuando se apruebe la seña.')
                    : result.status === 'expired'
                        ? (english ? 'The payment period has expired and the booking is not confirmed. If you paid, check the status again before making another payment.' : 'Venció el plazo de pago y la reserva no está confirmada. Si pagaste, verificá nuevamente el estado antes de realizar otro pago.')
                        : (english ? 'Your payment was not approved. The booking is not confirmed.' : 'Tu pago no fue aprobado. La reserva no está confirmada.'))}</p>
                <p>{english ? 'If you already paid, do not pay again.' : 'Si ya pagaste, no vuelvas a pagar.'}</p>
                {reference && <p className="bookingDepositReference">{english ? 'Reference' : 'Referencia'}: {reference}</p>}
                <a className="bookingDepositContact" href="https://wa.me/5491164990581" target="_blank" rel="noopener noreferrer">
                    {english ? 'Contact us on WhatsApp' : 'Contactanos por WhatsApp'}
                </a>
                {!error && result?.checkoutUrl && result.status !== 'processing' && <a href={result.checkoutUrl}>
                    {english ? 'Return to Mercado Pago' : 'Volver a Mercado Pago'}
                </a>}
            <Link href={bookingStepPath(locale, 1)}>{english ? 'Back to bookings' : 'Volver a reservas'}</Link>
        </article>
    </main>;
}
