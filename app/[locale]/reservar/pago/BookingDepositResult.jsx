'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { bookingStepPath } from '@/app/lib/bookingFlow';

const money = (value) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value);

export function BookingDepositResult({ locale, reference, token, paymentId }) {
    const english = locale === 'en';
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const [checking, setChecking] = useState(true);
    const [retry, setRetry] = useState(0);
    const check = useCallback(async (signal) => {
        const response = await fetch('/api/booking-deposit', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
            body: JSON.stringify({ reference, token, paymentId }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'No se pudo verificar el pago.');
        return data;
    }, [reference, token, paymentId]);

    useEffect(() => {
        const controller = new AbortController();
        let timer;
        let attempts = 0;
        async function poll() {
            setChecking(true);
            try {
                const data = await check(controller.signal);
                if (controller.signal.aborted) return;
                setResult(data);
                setError('');
                if (['pending', 'processing'].includes(data.status) && ++attempts < 24) timer = setTimeout(poll, 5000);
            } catch (err) {
                if (controller.signal.aborted) return;
                setError(err.message);
            } finally {
                if (!controller.signal.aborted) setChecking(false);
            }
        }
        poll();
        return () => { controller.abort(); clearTimeout(timer); };
    }, [check, retry]);

    const booking = result?.booking;
    const confirmed = result?.status === 'confirmed' && Boolean(booking?.bookingNumber);
    const pending = !result || ['pending', 'processing'].includes(result.status);
    const total = Number(booking?.price?.totalGross?.amount);
    const paid = Number(booking?.price?.totalPaid?.amount ?? result?.amount);
    const date = booking?.startTime && new Intl.DateTimeFormat(english ? 'en-GB' : 'es-AR', {
        timeZone: 'America/Argentina/Buenos_Aires', dateStyle: 'full', timeStyle: 'short',
    }).format(new Date(booking.startTime));

    return <main className="bookingDepositResult">
        <article aria-live="polite" aria-busy={checking}>
            <h1>{confirmed ? (result.testMode ? (english ? 'Test completed' : 'Prueba completada') : english ? 'Booking confirmed' : 'Reserva confirmada')
                : english ? 'Booking deposit' : 'Seña de tu reserva'}</h1>
            {result?.testMode && <p>{english ? 'Test environment: Bookeo is simulated. This does not create a real booking.' : 'Entorno de prueba: Bookeo está simulado. Esto no crea una reserva real.'}</p>}
            {confirmed ? <>
                <p>{english ? 'Booking number' : 'Número de reserva'}: <strong>{booking.bookingNumber}</strong></p>
                {booking.productName && <p>{booking.productName}</p>}
                {date && <p>{date}</p>}
                <p>{english ? 'Deposit paid through Mercado Pago' : 'Seña pagada por Mercado Pago'}: <strong>{money(result.amount)} ARS</strong></p>
                {Number.isFinite(total) && Number.isFinite(paid) && <p>{english ? 'Remaining balance' : 'Saldo pendiente'}: <strong>{money(Math.max(total - paid, 0))} ARS</strong></p>}
                {!result.testMode && <p>{english ? 'Bookeo will email your booking confirmation.' : 'Bookeo te enviará la confirmación de la reserva por email.'}</p>}
                <button type="button" onClick={() => window.print()}>{english ? 'Print booking' : 'Imprimir reserva'}</button>
            </> : <>
                <p>{error || (pending
                    ? (english ? 'We are checking your payment with Mercado Pago. Your booking will be confirmed once the deposit is approved.' : 'Estamos verificando tu pago con Mercado Pago. La reserva se confirmará cuando se apruebe la seña.')
                    : result.status === 'expired'
                        ? (english ? 'The payment period has expired and the booking is not confirmed. If you paid, check the status again before making another payment.' : 'Venció el plazo de pago y la reserva no está confirmada. Si pagaste, verificá nuevamente el estado antes de realizar otro pago.')
                        : (english ? 'Your payment was not approved. The booking is not confirmed.' : 'Tu pago no fue aprobado. La reserva no está confirmada.'))}</p>
                <p>{english ? 'If you already paid, do not pay again.' : 'Si ya pagaste, no vuelvas a pagar.'}</p>
                {reference && <p className="bookingDepositReference">{english ? 'Reference' : 'Referencia'}: {reference}</p>}
                <button type="button" disabled={checking} onClick={() => setRetry((value) => value + 1)}>
                    {checking ? (english ? 'Checking…' : 'Verificando…') : (english ? 'Check status' : 'Verificar estado')}
                </button>
                {!error && result?.checkoutUrl && result.status !== 'processing' && <a href={result.checkoutUrl}>
                    {english ? 'Return to Mercado Pago' : 'Volver a Mercado Pago'}
                </a>}
            </>}
            <Link href={bookingStepPath(locale, 1)}>{english ? 'Back to bookings' : 'Volver a reservas'}</Link>
        </article>
    </main>;
}
